import 'dart:convert';
import 'dart:io';

/// Fetches the public Bizgarh catalog document from the live site.
class CatalogApi {
  CatalogApi({
    this.origin = 'https://www.bizgarh.com',
    HttpClient? client,
    this.getJson,
  }) : _client = client;

  final String origin;
  final HttpClient? _client;

  /// Optional injectable getter for tests: `(path) => decoded JSON map`.
  final Future<Map<String, dynamic>> Function(String path)? getJson;

  Uri get coursesUri => Uri.parse('$origin/api/catalog/courses');
  Uri get webinarsUri => Uri.parse('$origin/api/catalog/webinars');

  Future<Map<String, dynamic>> fetchCourses() =>
      getJson?.call('/api/catalog/courses') ?? _get(coursesUri);

  Future<Map<String, dynamic>> fetchWebinars() =>
      getJson?.call('/api/catalog/webinars') ?? _get(webinarsUri);

  /// Changes whenever something is saved in Control.
  Future<Map<String, dynamic>> fetchVersion() =>
      getJson?.call('/api/catalog/version') ?? _get(Uri.parse('$origin/api/catalog/version'));

  /// Instructor pages as set in Control, and who is on the team.
  Future<Map<String, dynamic>> fetchInstructors() =>
      getJson?.call('/api/catalog/instructors') ?? _get(Uri.parse('$origin/api/catalog/instructors'));

  Future<Map<String, dynamic>> fetchStaff() =>
      getJson?.call('/api/catalog/staff') ?? _get(Uri.parse('$origin/api/catalog/staff'));

  /// Learners per course, the same live figures the website shows.
  Future<Map<String, dynamic>> fetchLearnerCounts() =>
      getJson?.call('/api/catalog/commerce') ??
      _get(
        Uri.parse('$origin/api/catalog/commerce'),
        body: const {'action': 'learner_counts'},
      );

  Future<Map<String, dynamic>> _get(Uri uri, {Map<String, dynamic>? body}) async {
    final client = _client ?? HttpClient();
    final owned = _client == null;
    try {
      final req = await client.openUrl(body == null ? 'GET' : 'POST', uri);
      // Before the body: nothing about the request may change once writing starts.
      req.followRedirects = true;
      req.headers.set(HttpHeaders.acceptHeader, 'application/json');
      if (body != null) {
        // The site answers this only to its own pages; this app is one of them.
        req.headers.set('Origin', origin);
        req.headers.contentType = ContentType.json;
        req.write(jsonEncode(body));
      }
      final res = await req.close().timeout(const Duration(seconds: 12));
      final text = await res.transform(utf8.decoder).join();
      if (res.statusCode < 200 || res.statusCode >= 300) {
        throw HttpException(
          'Catalog HTTP ${res.statusCode}',
          uri: uri,
        );
      }
      final decoded = jsonDecode(text);
      if (decoded is! Map) {
        throw const FormatException('Catalog response is not an object');
      }
      return Map<String, dynamic>.from(decoded);
    } finally {
      if (owned) client.close(force: true);
    }
  }
}
