import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_web_auth_2/flutter_web_auth_2.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../data/site_api.dart';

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
  });

  final String name;
  final String email;
  final String password;
}

/// An email code the site has sent and the app is waiting for.
class PendingOtp {
  PendingOtp({
    required this.email,
    required this.purpose,
    this.signup,
    this.resetToken,
  });

  final String email;
  final String purpose; // signup | reset
  final PendingSignup? signup;

  /// Set once a reset code is verified: the server's one-time token for the new password.
  String? resetToken;
}

/// Learner sign-in — the same accounts as www.bizgarh.com, kept on the site's server.
class AuthState extends ChangeNotifier {
  AuthState({bool signedIn = false, SiteApi? api})
      : _signedIn = signedIn,
        api = api ?? SiteApi.shared;

  static const _sessionEmailKey = 'bizgarh_session_email';
  static const _sessionNameKey = 'bizgarh_session_name';
  // Set when the session came from the website's accounts (server).
  static const _sessionServerKey = 'bizgarh_session_server';
  // Accounts older versions kept only on the phone (and their demo logins).
  static const _oldLocalUsersKey = 'bizgarh_local_users_v1';

  /// Returned by [signInWithGoogle] when the person closed the Google window.
  static const cancelled = '__cancelled__';

  static const _offline = 'No internet connection. Check your network and try again.';

  final SiteApi api;

  bool _signedIn;
  String _name = '';
  String _email = '';
  PendingOtp? _pendingOtp;
  bool _ready = false;
  String _phone = '';
  String _createdAt = '';
  String? _notice;

  bool get isSignedIn => _signedIn;
  bool get isReady => _ready;
  String get name => _name;
  String get email => _email;
  /// Mobile number and account date the site sent with the last login ('' when it sent none).
  String get phone => _phone;
  String get createdAt => _createdAt;

  /// Why the login screen is showing, when the app itself signed the person out.
  String? get notice => _notice;
  void clearNotice() => _notice = null;

  AuthSession? get session =>
      _signedIn ? AuthSession(name: _name, email: _email) : null;
  PendingOtp? get pendingOtp => _pendingOtp;

  Future<void> restore() async {
    await api.load();
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_oldLocalUsersKey);
    final email = (prefs.getString(_sessionEmailKey) ?? '').trim().toLowerCase();
    final name = (prefs.getString(_sessionNameKey) ?? '').trim();
    final fromServer = prefs.getBool(_sessionServerKey) ?? false;
    if (email.isNotEmpty && fromServer) {
      _signedIn = true;
      _email = email;
      _name = name.isNotEmpty ? name : email.split('@').first;
    } else if (email.isNotEmpty) {
      // A phone-only account from an older version: it never existed on the website.
      await prefs.remove(_sessionEmailKey);
      await prefs.remove(_sessionNameKey);
      await prefs.remove(_sessionServerKey);
    }
    _ready = true;
    notifyListeners();
  }

  Future<String?> login({
    required String email,
    required String password,
  }) async {
    final key = email.trim().toLowerCase();
    if (key.isEmpty || password.isEmpty) return 'Enter email and password';

    // Learner login first, then staff (Control / CRM) — the same order as the website.
    final learner = await api.post('/api/auth/login', {'email': key, 'password': password});
    if (learner != null && learner.ok) {
      await _setSession(
        name: _nameFrom(learner.body['user'], key),
        email: key,
        user: learner.body['user'],
      );
      return null;
    }
    final learnerCode = learner?.code ?? '';
    if (learnerCode == 'rate_limited' || learnerCode == 'account_pending' || learnerCode == 'account_blocked') {
      return learner!.error('Could not sign in');
    }
    final staff = await api.post('/api/auth/staff-login', {'email': key, 'password': password});
    if (staff != null && staff.ok) {
      await _setSession(name: _nameFrom(staff.body['staff'], key), email: key);
      return null;
    }
    final staffCode = staff?.code ?? '';
    if (staffCode == 'locked' || staffCode == 'inactive' || staffCode == 'password_reset_required') {
      return staff!.error('Could not sign in');
    }
    if (learner == null && staff == null) return _offline;
    return 'Wrong email or password';
  }

  /// Google sign-in through the website: Chrome opens Google, the site checks the account and
  /// sends the app a one-time ticket (bizgarh://auth?ticket=...).
  Future<String?> signInWithGoogle() async {
    String result;
    try {
      result = await FlutterWebAuth2.authenticate(
        url: '${api.origin}/auth/google?next=app-login',
        callbackUrlScheme: 'bizgarh',
      );
    } on PlatformException catch (e) {
      if (e.code == 'CANCELED') return cancelled;
      return 'Google login could not open. Try again.';
    } catch (_) {
      return 'Google login could not open. Try again.';
    }
    final back = Uri.tryParse(result);
    final err = back?.queryParameters['error'] ?? '';
    if (err.isNotEmpty) return err;
    final ticket = back?.queryParameters['ticket'] ?? '';
    if (ticket.isEmpty) return 'Google login did not finish. Try again.';
    final res = await api.get('/api/auth/ticket/${Uri.encodeComponent(ticket)}');
    if (res == null) return _offline;
    final user = res.body['user'];
    final mail = user is Map ? '${user['email'] ?? ''}'.trim().toLowerCase() : '';
    if (!res.ok || mail.isEmpty) return res.error('Google login failed. Try again.');
    await _setSession(name: _nameFrom(user, mail), email: mail, user: user);
    return null;
  }

  /// Start signup: the site emails a 6-digit code to the address.
  Future<String?> beginSignup({
    required String name,
    required String email,
    required String password,
  }) async {
    final n = name.trim();
    final key = email.trim().toLowerCase();
    if (n.isEmpty) return 'Enter your name';
    if (!key.contains('@') || !key.contains('.')) return 'Enter a valid email address';
    if (password.length < 4) return 'Password must be at least 4 characters';
    final res = await api.post('/api/auth/send-otp', {'email': key, 'purpose': 'signup', 'name': n});
    if (res == null) return _offline;
    if (!res.ok) return res.error('Could not send the code. Try again.');
    _pendingOtp = PendingOtp(
      email: key,
      purpose: 'signup',
      signup: PendingSignup(name: n, email: key, password: password),
    );
    notifyListeners();
    return null;
  }

  Future<String?> beginPasswordReset(String email) async {
    final key = email.trim().toLowerCase();
    if (!key.contains('@')) return 'Enter your email address';
    final res = await api.post('/api/auth/send-otp', {'email': key, 'purpose': 'reset'});
    if (res == null) return _offline;
    if (!res.ok) return res.error('Could not send the code. Try again.');
    _pendingOtp = PendingOtp(email: key, purpose: 'reset');
    notifyListeners();
    return null;
  }

  Future<String?> resendOtp() async {
    final cur = _pendingOtp;
    if (cur == null) return 'Start again';
    final res = await api.post('/api/auth/send-otp', {
      'email': cur.email,
      'purpose': cur.purpose,
      if (cur.signup != null) 'name': cur.signup!.name,
    });
    if (res == null) return _offline;
    if (!res.ok) return res.error('Could not send the code. Try again.');
    return null;
  }

  void clearOtp() {
    _pendingOtp = null;
    notifyListeners();
  }

  Future<String?> verifyOtp(String typed) async {
    final row = _pendingOtp;
    if (row == null) return 'Start again';
    final code = typed.trim();
    if (code.length != 6) return 'Enter the 6-digit code';
    final res = await api.post('/api/auth/verify-otp', {
      'email': row.email,
      'code': code,
      'purpose': row.purpose,
    });
    if (res == null) return _offline;
    if (!res.ok) return res.error('Wrong code');

    if (row.purpose == 'reset') {
      final token = '${res.body['resetToken'] ?? ''}';
      if (token.isEmpty) return 'Could not verify. Request a new code.';
      row.resetToken = token;
      return null; // the screen asks for the new password next
    }

    final s = row.signup;
    if (s == null) return 'Start again';
    final reg = await api.post('/api/auth/register', {
      'email': s.email,
      'password': s.password,
      'name': s.name,
    });
    if (reg == null) return _offline;
    // The code proved the email, so an existing account simply signs in.
    if (!reg.ok && reg.code != 'account_exists') return reg.error('Could not create the account');
    _pendingOtp = null;
    await _setSession(
      name: _nameFrom(reg.body['user'], s.email, fallback: s.name),
      email: s.email,
      user: reg.body['user'],
    );
    return null;
  }

  Future<String?> completePasswordReset(String newPassword) async {
    final row = _pendingOtp;
    final token = row?.resetToken ?? '';
    if (row == null || row.purpose != 'reset' || token.isEmpty) return 'Start again';
    if (newPassword.length < 4) return 'Password must be at least 4 characters';
    final res = await api.post('/api/auth/reset-password', {
      'email': row.email,
      'resetToken': token,
      'password': newPassword,
    });
    if (res == null) return _offline;
    if (!res.ok) return res.error('Could not update the password');
    _pendingOtp = null;
    await _setSession(
      name: _nameFrom(res.body['user'], row.email),
      email: row.email,
      user: res.body['user'],
    );
    return null;
  }

  static String _nameFrom(Object? user, String email, {String fallback = ''}) {
    final n = user is Map ? '${user['name'] ?? ''}'.trim() : '';
    if (n.isNotEmpty && n.toLowerCase() != email) return n;
    if (fallback.trim().isNotEmpty) return fallback.trim();
    return email.split('@').first;
  }

  Future<void> _setSession({
    required String name,
    required String email,
    Object? user,
  }) async {
    _signedIn = true;
    _notice = null;
    _phone = user is Map ? '${user['phone'] ?? ''}'.trim() : '';
    _createdAt = user is Map ? '${user['createdAt'] ?? ''}'.trim() : '';
    _name = name;
    _email = email.toLowerCase();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_sessionEmailKey, _email);
    await prefs.setString(_sessionNameKey, _name);
    await prefs.setBool(_sessionServerKey, true);
    notifyListeners();
  }

  /// Save the name and mobile number on the account. Returns an error, or null when saved.
  Future<String?> updateProfile({required String name, required String phone}) async {
    final email = _email;
    final res = await api.post('/api/auth/profile', {'name': name, 'phone': phone});
    if (res == null) return _offline;
    if (res.status == 401) {
      await sessionExpired();
      return expiredText;
    }
    if (!res.ok) return res.error('Could not save your profile. Try again.');
    if (!_signedIn || _email != email) return null;
    _name = name;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_sessionNameKey, name);
    notifyListeners();
    return null;
  }

  static const expiredText = 'Your login has expired. Please log in again.';

  /// The site no longer accepts this login (it lasts 30 days): back to the login screen.
  Future<void> sessionExpired() async {
    if (!_signedIn) return;
    _notice = expiredText;
    await signOut();
  }

  Future<void> signOut() async {
    _signedIn = false;
    _name = '';
    _email = '';
    _phone = '';
    _createdAt = '';
    _pendingOtp = null;
    // Best effort: also end the session on the site; the phone forgets it either way.
    // ignore: unawaited_futures
    api.endSession();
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
