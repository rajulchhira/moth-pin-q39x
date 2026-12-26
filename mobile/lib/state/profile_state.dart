import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Editable learner profile mirrored from the website Account → Edit Profile pane.
/// Name and mobile live on the account (AuthState.updateProfile); the rest is kept on this
/// phone for each account, the way the website keeps it in the browser.
class ProfileState extends ChangeNotifier {
  ProfileState({
    this.name = '',
    this.email = '',
    this.phone = '',
    this.gender = '',
    this.dobIso = '',
    this.country = 'India',
    this.state = '',
    this.city = '',
    this.pin = '',
    this.joined = '',
  });

  String name;
  String email;
  String phone;
  /// Male / Female only (no Prefer not to say).
  String gender;
  /// Stored as YYYY-MM-DD; UI shows dd-mm-yyyy.
  String dobIso;
  String country;
  String state;
  String city;
  String pin;
  String joined;
  Uint8List? photoBytes;

  static String _key(String email) => 'bizgarh_profile_v1:$email';

  static String _joinedLabel(String iso) {
    final at = DateTime.tryParse(iso)?.toLocal();
    if (at == null) return '';
    const months = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    return 'Joined ${months[at.month - 1]} ${at.year}';
  }

  /// Sync name/email after Login / Create account (www setUser), then what this phone
  /// remembers for that account. [phone] and [createdAt] come from the site when it sends them.
  Future<void> applyAccount({
    required String name,
    required String email,
    String phone = '',
    String createdAt = '',
  }) async {
    final mail = email.trim().toLowerCase();
    this.name = name.trim();
    this.email = mail;
    this.phone = phone;
    joined = _joinedLabel(createdAt);
    notifyListeners();

    Map<String, dynamic> row = const {};
    try {
      final prefs = await SharedPreferences.getInstance();
      final decoded = jsonDecode(prefs.getString(_key(mail)) ?? '{}');
      if (decoded is Map) row = Map<String, dynamic>.from(decoded);
    } catch (_) {
      // a broken copy only means filling these fields again
    }
    if (this.email != mail) return; // someone else signed in meanwhile
    String text(String k) => '${row[k] ?? ''}';
    if (this.phone.isEmpty) this.phone = text('phone');
    gender = text('gender');
    dobIso = text('dob');
    country = row.containsKey('country') ? text('country') : 'India';
    state = text('state');
    city = text('city');
    pin = text('pin');
    if (joined.isEmpty) joined = text('joined');
    try {
      final photo = text('photo');
      photoBytes = photo.isEmpty ? null : base64Decode(photo);
    } catch (_) {
      photoBytes = null;
    }
    notifyListeners();
    if (joined.isNotEmpty && joined != text('joined')) await save();
  }

  /// Remember this account's profile on the phone.
  Future<void> save() async {
    if (email.isEmpty) return;
    final key = _key(email);
    final row = jsonEncode({
      'phone': phone,
      'gender': gender,
      'dob': dobIso,
      'country': country,
      'state': state,
      'city': city,
      'pin': pin,
      'joined': joined,
      if (photoBytes != null) 'photo': base64Encode(photoBytes!),
    });
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(key, row);
  }

  void clearAccount() {
    name = '';
    email = '';
    phone = '';
    gender = '';
    dobIso = '';
    country = 'India';
    state = '';
    city = '';
    pin = '';
    joined = '';
    photoBytes = null;
    notifyListeners();
  }

  String get initials {
    final parts = name
        .trim()
        .split(RegExp(r'\s+'))
        .where((p) => p.isNotEmpty)
        .toList();
    if (parts.isEmpty) return '?';
    if (parts.length == 1) {
      return parts.first.substring(0, 1).toUpperCase();
    }
    return (parts.first[0] + parts.last[0]).toUpperCase();
  }

  void update({
    String? name,
    String? phone,
    String? gender,
    String? dobIso,
    String? country,
    String? state,
    String? city,
    String? pin,
    Uint8List? photoBytes,
    bool clearPhoto = false,
  }) {
    if (name != null) this.name = name;
    if (phone != null) this.phone = phone;
    if (gender != null) {
      this.gender = (gender == 'Male' || gender == 'Female') ? gender : '';
    }
    if (dobIso != null) this.dobIso = dobIso;
    if (country != null) this.country = country;
    if (state != null) this.state = state;
    if (city != null) this.city = city;
    if (pin != null) this.pin = pin;
    if (clearPhoto) {
      this.photoBytes = null;
    } else if (photoBytes != null) {
      this.photoBytes = photoBytes;
    }
    notifyListeners();
  }

  Future<void> setPhoto(Uint8List bytes) async {
    photoBytes = bytes;
    notifyListeners();
    await save();
  }
}

class ProfileScope extends InheritedNotifier<ProfileState> {
  const ProfileScope({
    super.key,
    required ProfileState notifier,
    required super.child,
  }) : super(notifier: notifier);

  static ProfileState of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<ProfileScope>();
    return scope?.notifier ?? ProfileState();
  }

  static ProfileState read(BuildContext context) {
    final scope = context.getInheritedWidgetOfExactType<ProfileScope>();
    return scope?.notifier ?? ProfileState();
  }
}

/// DOB helpers matching www.bizgarh.com Edit Profile (dd-mm-yyyy display).
abstract final class DobFormat {
  static String toDisplay(String? raw) {
    if (raw == null || raw.trim().isEmpty) return '';
    final v = raw.trim();
    final iso = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$').firstMatch(v);
    if (iso != null) {
      return '${iso.group(3)}-${iso.group(2)}-${iso.group(1)}';
    }
    final dmy = RegExp(r'^(\d{2})-(\d{2})-(\d{4})$').firstMatch(v);
    if (dmy != null) return v;
    return v;
  }

  static String maskDigits(String raw) {
    final digits = raw.replaceAll(RegExp(r'\D'), '');
    final buf = StringBuffer();
    for (var i = 0; i < digits.length && i < 8; i++) {
      if (i == 2 || i == 4) buf.write('-');
      buf.write(digits[i]);
    }
    return buf.toString();
  }

  /// Returns YYYY-MM-DD or null if incomplete/invalid.
  static String? toIso(String display) {
    final m = RegExp(r'^(\d{2})-(\d{2})-(\d{4})$').firstMatch(display.trim());
    if (m == null) return null;
    final dd = int.tryParse(m.group(1)!);
    final mm = int.tryParse(m.group(2)!);
    final yyyy = int.tryParse(m.group(3)!);
    if (dd == null || mm == null || yyyy == null) return null;
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31 || yyyy < 1900 || yyyy > 2100) {
      return null;
    }
    try {
      final dt = DateTime(yyyy, mm, dd);
      if (dt.day != dd || dt.month != mm || dt.year != yyyy) return null;
      return '${yyyy.toString().padLeft(4, '0')}-'
          '${mm.toString().padLeft(2, '0')}-'
          '${dd.toString().padLeft(2, '0')}';
    } catch (_) {
      return null;
    }
  }
}
