import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../data/local_users.dart';

class AuthSession {
  const AuthSession({required this.name, required this.email});

  final String name;
  final String email;
}

class PendingSignup {
  const PendingSignup({
    required this.name,
    required this.email,
    required this.password,
    this.inviteCode = '',
  });

  final String name;
  final String email;
  final String password;
  final String inviteCode;
}

class PendingOtp {
  PendingOtp({
    required this.email,
    required this.code,
    required this.purpose,
    required this.expiresAt,
    this.signup,
  });

  final String email;
  final String code;
  final String purpose; // signup | reset
  final DateTime expiresAt;
  final PendingSignup? signup;
}

/// Learner auth — mirrors www login / create-account / Gmail OTP overlays.
class AuthState extends ChangeNotifier {
  AuthState({bool signedIn = false}) : _signedIn = signedIn;

  static const _sessionEmailKey = 'bizgarh_session_email';
  static const _sessionNameKey = 'bizgarh_session_name';
  // Set when the session came from the website's accounts (server), not this phone's list.
  static const _sessionServerKey = 'bizgarh_session_server';
  static const _origin = 'https://www.bizgarh.com';

  bool _signedIn;
  String _name = '';
  String _email = '';
  PendingOtp? _pendingOtp;
  bool _ready = false;

  bool get isSignedIn => _signedIn;
  bool get isReady => _ready;
  String get name => _name;
  String get email => _email;
  AuthSession? get session =>
      _signedIn ? AuthSession(name: _name, email: _email) : null;
  PendingOtp? get pendingOtp => _pendingOtp;

  Future<void> restore() async {
    await LocalUsers.load();
    final prefs = await SharedPreferences.getInstance();
    final email = (prefs.getString(_sessionEmailKey) ?? '').trim().toLowerCase();
    final name = (prefs.getString(_sessionNameKey) ?? '').trim();
    final fromServer = prefs.getBool(_sessionServerKey) ?? false;
    if (email.isNotEmpty && fromServer) {
      // Website account: it lives on the server, not in this phone's list.
      _signedIn = true;
      _email = email;
      _name = name.isNotEmpty ? name : email.split('@').first;
    } else if (email.isNotEmpty) {
      final user = await LocalUsers.find(email);
      if (user != null && user.status == 'active') {
        _signedIn = true;
        _email = user.email;
        _name = name.isNotEmpty ? name : user.name;
      } else {
        await prefs.remove(_sessionEmailKey);
        await prefs.remove(_sessionNameKey);
      }
    }
    _ready = true;
    notifyListeners();
  }

  Future<String?> login({
    required String email,
    required String password,
  }) async {
    final key = email.trim().toLowerCase();
    final pass = password;
    if (key.isEmpty || pass.isEmpty) return 'Enter email and password';

    // The same accounts as www.bizgarh.com: learner login first, then staff (Control / CRM).
    final learner = await _postJson('/api/auth/login', {'email': key, 'password': pass});
    if (learner != null && learner['ok'] == true) {
      final u = learner['user'];
      final n = u is Map ? '${u['name'] ?? ''}'.trim() : '';
      await _setSession(name: n.isNotEmpty ? n : key.split('@').first, email: key, fromServer: true);
      return null;
    }
    final learnerCode = learner == null ? '' : '${learner['code'] ?? ''}';
    if (learnerCode == 'rate_limited' || learnerCode == 'account_pending' || learnerCode == 'account_blocked') {
      return '${learner!['error'] ?? 'Could not sign in'}';
    }
    final staff = await _postJson('/api/auth/staff-login', {'email': key, 'password': pass});
    if (staff != null && staff['ok'] == true) {
      final s = staff['staff'];
      final n = s is Map ? '${s['name'] ?? ''}'.trim() : '';
      await _setSession(name: n.isNotEmpty ? n : key.split('@').first, email: key, fromServer: true);
      return null;
    }
    final staffCode = staff == null ? '' : '${staff['code'] ?? ''}';
    if (staffCode == 'locked' || staffCode == 'inactive' || staffCode == 'password_reset_required') {
      return '${staff!['error'] ?? 'Could not sign in'}';
    }

    // Accounts made on this phone (offline / demo).
    final user = await LocalUsers.find(key);
    if (user == null || user.password != pass) {
      if (learner == null && staff == null) {
        return 'No internet connection. Check your network and try again.';
      }
      return 'Wrong email or password';
    }
    if (user.status == 'pending') {
      return 'This account is waiting for admin approval';
    }
    if (user.status == 'blocked') return 'This account is blocked';
    await _setSession(name: user.name, email: user.email);
    return null;
  }

  /// Start signup → OTP (Gmail-only, same rule as www).
  Future<String?> beginSignup({
    required String name,
    required String email,
    required String password,
    String inviteCode = '',
  }) async {
    final n = name.trim();
    final key = email.trim().toLowerCase();
    if (n.isEmpty) return 'Enter your name';
    if (!key.endsWith('@gmail.com')) {
      return 'Sign up with a Gmail address. We send the OTP there.';
    }
    if (password.length < 4) return 'Password must be at least 4 characters';
    final existing = await LocalUsers.find(key);
    if (existing != null) {
      return 'This email already has an account. Login instead.';
    }
    _issueOtp(
      email: key,
      purpose: 'signup',
      signup: PendingSignup(
        name: n,
        email: key,
        password: password,
        inviteCode: inviteCode.trim(),
      ),
    );
    return null;
  }

  Future<String?> beginPasswordReset(String email) async {
    final key = email.trim().toLowerCase();
    final user = await LocalUsers.find(key);
    if (user == null) return 'No account found for this email';
    if (user.password.isEmpty) {
      return 'This account uses a social login. Continue with that instead.';
    }
    _issueOtp(email: key, purpose: 'reset');
    return null;
  }

  void _issueOtp({
    required String email,
    required String purpose,
    PendingSignup? signup,
  }) {
    final code = (100000 + Random().nextInt(900000)).toString();
    _pendingOtp = PendingOtp(
      email: email,
      code: code,
      purpose: purpose,
      expiresAt: DateTime.now().add(const Duration(minutes: 5)),
      signup: signup,
    );
    notifyListeners();
  }

  void resendOtp() {
    final cur = _pendingOtp;
    if (cur == null) return;
    _issueOtp(email: cur.email, purpose: cur.purpose, signup: cur.signup);
  }

  void clearOtp() {
    _pendingOtp = null;
    notifyListeners();
  }

  Future<String?> verifyOtp(String typed) async {
    final row = _pendingOtp;
    if (row == null) return 'Start again';
    if (DateTime.now().isAfter(row.expiresAt)) {
      return 'OTP expired. Resend it.';
    }
    if (typed.trim() != row.code) return 'Wrong OTP';
    if (row.purpose == 'signup') {
      final s = row.signup;
      if (s == null) return 'Start again';
      await LocalUsers.upsert(
        LocalUser(
          name: s.name,
          email: s.email,
          password: s.password,
          status: 'active',
        ),
      );
      _pendingOtp = null;
      await _setSession(name: s.name, email: s.email);
      return null;
    }
    if (row.purpose == 'reset') {
      // Stay on OTP flow — caller collects new password next.
      return null;
    }
    return 'Start again';
  }

  Future<String?> completePasswordReset(String newPassword) async {
    final row = _pendingOtp;
    if (row == null || row.purpose != 'reset') return 'Start again';
    if (newPassword.length < 4) return 'Password must be at least 4 characters';
    final user = await LocalUsers.find(row.email);
    if (user == null) return 'No account found for this email';
    await LocalUsers.upsert(
      LocalUser(
        name: user.name,
        email: user.email,
        password: newPassword,
        status: user.status,
        created: user.created,
      ),
    );
    _pendingOtp = null;
    await _setSession(name: user.name, email: user.email);
    return null;
  }

  Future<void> _setSession({
    required String name,
    required String email,
    bool fromServer = false,
  }) async {
    _signedIn = true;
    _name = name;
    _email = email.toLowerCase();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_sessionEmailKey, _email);
    await prefs.setString(_sessionNameKey, _name);
    await prefs.setBool(_sessionServerKey, fromServer);
    notifyListeners();
  }

  /// POST JSON to the live site. Returns the decoded body, or null when offline / no answer.
  Future<Map<String, dynamic>?> _postJson(String path, Map<String, dynamic> body) async {
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 12);
    try {
      final req = await client.postUrl(Uri.parse('$_origin$path'));
      req.headers.contentType = ContentType.json;
      req.headers.set(HttpHeaders.acceptHeader, 'application/json');
      req.write(jsonEncode(body));
      final res = await req.close().timeout(const Duration(seconds: 15));
      final text = await res.transform(utf8.decoder).join();
      final out = <String, dynamic>{};
      try {
        final decoded = jsonDecode(text);
        if (decoded is Map) out.addAll(Map<String, dynamic>.from(decoded));
      } catch (_) {
        // not JSON (e.g. an error page) — treated as a failed answer below
      }
      out['httpStatus'] = res.statusCode;
      return out;
    } on SocketException {
      return null;
    } on TimeoutException {
      return null;
    } on HandshakeException {
      return null;
    } catch (_) {
      return null;
    } finally {
      client.close(force: true);
    }
  }

  Future<void> signOut() async {
    _signedIn = false;
    _name = '';
    _email = '';
    _pendingOtp = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_sessionEmailKey);
    await prefs.remove(_sessionNameKey);
    await prefs.remove(_sessionServerKey);
    notifyListeners();
  }
}

class AuthScope extends InheritedNotifier<AuthState> {
  const AuthScope({
    super.key,
    required AuthState notifier,
    required super.child,
  }) : super(notifier: notifier);

  static AuthState of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AuthScope>();
    return scope?.notifier ?? AuthState(signedIn: false);
  }

  static AuthState read(BuildContext context) {
    final scope = context.getInheritedWidgetOfExactType<AuthScope>();
    return scope?.notifier ?? AuthState(signedIn: false);
  }
}
