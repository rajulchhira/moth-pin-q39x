import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:shared_preferences/shared_preferences.dart';

/// One answer from www.bizgarh.com: the HTTP status and the decoded JSON body.
class SiteResponse {
  const SiteResponse(this.status, this.body);

  final int status;
  final Map<String, dynamic> body;

  bool get ok => status >= 200 && status < 300 && body['ok'] != false;
  String get code => '${body['code'] ?? ''}';

  /// The server's own message, or [fallback].
  String error([String fallback = 'Something went wrong. Try again.']) {
    final e = '${body['error'] ?? ''}'.trim();
    return e.isNotEmpty ? e : fallback;
  }
}

/// Talks to the live site the way the website does, and keeps its session cookies
/// (bg_s for learners, bg_staff for staff) so the app stays signed in.
class SiteApi {
  SiteApi({this.origin = 'https://www.bizgarh.com', this.fake});

  /// Tests answer requests with this instead of the network.
  final Future<SiteResponse?> Function(String method, String path, Map<String, dynamic>? body)? fake;

  /// The one the app uses.
  static final SiteApi shared = SiteApi();

  static const _cookieKey = 'bizgarh_site_cookies_v1';

  final String origin;
  final Map<String, String> _cookies = {};
  bool _loaded = false;

  /// bg_s = learner session, bg_staff = staff session (names from functions/_shared/session.js).
  bool get hasSession => _cookies.containsKey('bg_s') || _cookies.containsKey('bg_staff');

  Future<void> load() async {
    if (_loaded || fake != null) return;
    _loaded = true;
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_cookieKey);
      if (raw == null || raw.isEmpty) return;
      final decoded = jsonDecode(raw);
      if (decoded is Map) {
        decoded.forEach((k, v) => _cookies['$k'] = '$v');
      }
    } catch (_) {
      // a broken store only means signing in again
    }
  }

  Future<void> clear() async {
    _cookies.clear();
    if (fake != null) return;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_cookieKey);
  }

  Future<SiteResponse?> post(
    String path,
    Map<String, dynamic> body, {
    Duration timeout = const Duration(seconds: 20),
  }) =>
      _send('POST', path, body, timeout: timeout);

  Future<SiteResponse?> get(String path) => _send('GET', path, null);

  /// Ends the session on the site. The phone forgets its cookies first, so a slow answer
  /// can never wipe the session of whoever logs in next.
  Future<void> endSession() async {
    await load();
    final old = Map<String, String>.from(_cookies);
    await clear();
    await _send('POST', '/api/auth/logout', const {}, cookies: old);
  }

  /// Returns null when the phone is offline or the site did not answer.
  Future<SiteResponse?> _send(
    String method,
    String path,
    Map<String, dynamic>? body, {
    Map<String, String>? cookies,
    Duration timeout = const Duration(seconds: 20),
  }) async {
    final f = fake;
    if (f != null) return f(method, path, body);
    await load();
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 12);
    try {
      final req = await client.openUrl(method, Uri.parse('$origin$path'));
      req.followRedirects = false;
      req.headers.set(HttpHeaders.acceptHeader, 'application/json');
      // The site only accepts account changes from its own pages; this app is one of them.
      req.headers.set('Origin', origin);
      req.headers.set(HttpHeaders.refererHeader, '$origin/app');
      final sent = cookies ?? _cookies;
      if (sent.isNotEmpty) {
        req.headers.set(
          HttpHeaders.cookieHeader,
          sent.entries.map((e) => '${e.key}=${e.value}').join('; '),
        );
      }
      if (body != null) {
        req.headers.contentType = ContentType.json;
        req.write(jsonEncode(body));
      }
      final res = await req.close().timeout(timeout);
      if (cookies == null) await _keepCookies(res);
      final text = await res.transform(utf8.decoder).join();
      final out = <String, dynamic>{};
      try {
        final decoded = jsonDecode(text);
        if (decoded is Map) out.addAll(Map<String, dynamic>.from(decoded));
      } catch (_) {
        // not JSON (an error page): the status code still tells what happened
      }
      return SiteResponse(res.statusCode, out);
    } on SocketException {
      return null;
    } on TimeoutException {
      return null;
    } on HandshakeException {
      return null;
    } on HttpException {
      return null;
    } catch (_) {
      return null;
    } finally {
      client.close(force: true);
    }
  }

  Future<void> _keepCookies(HttpClientResponse res) async {
    final raw = res.headers[HttpHeaders.setCookieHeader];
    if (raw == null || raw.isEmpty) return;
    var changed = false;
    for (final line in raw) {
      final first = line.split(';').first;
      final eq = first.indexOf('=');
      if (eq < 1) continue;
      final name = first.substring(0, eq).trim();
      final value = first.substring(eq + 1).trim();
      final expired = value.isEmpty || RegExp(r'max-age=0\b', caseSensitive: false).hasMatch(line);
      if (expired) {
        changed = _cookies.remove(name) != null || changed;
      } else if (_cookies[name] != value) {
        _cookies[name] = value;
        changed = true;
      }
    }
    if (!changed) return;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_cookieKey, jsonEncode(_cookies));
  }
}
