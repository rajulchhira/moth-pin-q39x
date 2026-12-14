import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../data/catalog_api.dart';
import '../data/catalog_merge.dart';
import '../data/site_api.dart';
import '../data/sample_data.dart';
import '../models/course.dart';

/// Live course catalog — boots from bundled sample, then hydrates from
/// `https://www.bizgarh.com/api/catalog/courses` so Control publishes appear
/// without shipping a new APK for every classroom change.
class CatalogState extends ChangeNotifier {
  CatalogState({
    CatalogApi? api,
    this.autoRefresh = true,
  }) : _api = api ?? CatalogApi();

  static const _cacheKey = 'bizgarh.catalog.courses.v1';

  final CatalogApi _api;
  final bool autoRefresh;

  List<Course> _courses = List<Course>.from(SampleData.courses);
  List<Mentor> _mentors = List<Mentor>.from(SampleData.mentors);
  List<LiveClass> _upcomingLive = List<LiveClass>.from(SampleData.upcomingLive);
  bool _loading = false;
  bool _hydrated = false;

  // The signed-in learner's own classrooms, from the site (what they bought or were given).
  List<_Owned> _mine = const [];
  Map<String, int> _doneByCourse = const {};
  bool _mineLoading = false;
  bool _mineLoaded = false;
  String? _mineError;
  String? _error;
  DateTime? _updatedAt;

  List<Course> get courses => _courses;
  List<Mentor> get mentors => _mentors;
  List<LiveClass> get upcomingLive => _upcomingLive;
  bool get loading => _loading;
  bool get hydrated => _hydrated;
  String? get error => _error;
  DateTime? get updatedAt => _updatedAt;
  String get origin => _api.origin;
  bool get mineLoading => _mineLoading;
  bool get mineLoaded => _mineLoaded;
  String? get mineError => _mineError;

  List<Course> featuredCourses() => List<Course>.from(_courses);
  List<Course> popularCourses() => List<Course>.from(_courses);

  List<Course> search({required String query, required String category}) {
    final q = query.trim().toLowerCase();
    return _courses.where((c) {
      final catOk = category == 'all' || c.category == category;
      if (!catOk) return false;
      if (q.isEmpty) return true;
      return c.title.toLowerCase().contains(q) ||
          c.instructor.toLowerCase().contains(q) ||
          c.category.toLowerCase().contains(q) ||
          c.coverLabel.toLowerCase().contains(q);
    }).toList(growable: false);
  }

  Course? byId(String id) {
    for (final c in _courses) {
      if (c.id == id) return c;
    }
    return null;
  }

  bool owns(String courseId) => _mine.any((m) => m.courseId == courseId);

  /// The learner's classrooms, resolved against the live course list.
  List<EnrolledCourse> enrolled() {
    final out = <EnrolledCourse>[];
    for (final m in _mine) {
      final course = byId(m.courseId);
      if (course == null) continue;
      final total = course.lessons;
      final done = _doneByCourse[m.courseId] ?? 0;
      final progress = total > 0 ? (done / total).clamp(0.0, 1.0).toDouble() : 0.0;
      out.add(
        EnrolledCourse(
          course: course,
          progress: progress,
          nextLesson: total <= 0
              ? 'Open the classroom to start'
              : progress >= 1
                  ? 'All $total lessons finished'
                  : done == 0
                      ? 'Start with lesson 1 of $total'
                      : 'Next: lesson ${done + 1} of $total',
          status: progress >= 1 ? 'Completed' : 'In progress',
          purchasedAt: m.at,
        ),
      );
    }
    return out;
  }

  /// Load what the signed-in learner owns and how far they got (www My Learning).
  Future<void> loadMine(SiteApi site) async {
    if (_mineLoading) return;
    _mineLoading = true;
    _mineError = null;
    notifyListeners();
    try {
      final res = await site.post('/api/catalog/commerce', {'action': 'my_enrolls'});
      if (res == null) {
        _mineError = 'No internet connection. Pull down to try again.';
        return;
      }
      if (res.status == 401) {
        _mineError = 'Please log out and log in again to see your classrooms.';
        return;
      }
      if (!res.ok) {
        _mineError = res.error('Could not load your classrooms.');
        return;
      }
      final rows = res.body['enrolls'] is List ? res.body['enrolls'] as List : const [];
      final seen = <String>{};
      final mine = <_Owned>[];
      for (final raw in rows) {
        if (raw is! Map) continue;
        final id = '${raw['courseId'] ?? ''}'.trim();
        if (id.isEmpty || !seen.add(id)) continue;
        mine.add(_Owned(id, '${raw['at'] ?? ''}', '${raw['source'] ?? ''}'));
      }
      final ids = res.body['courseIds'] is List ? res.body['courseIds'] as List : const [];
      for (final raw in ids) {
        final id = '$raw'.trim();
        if (id.isNotEmpty && seen.add(id)) mine.add(_Owned(id, '', ''));
      }
      _mine = mine;
      _mineLoaded = true;
      await _loadProgress(site);
    } finally {
      _mineLoading = false;
      notifyListeners();
    }
  }

  Future<void> _loadProgress(SiteApi site) async {
    final res = await site.get('/api/progress');
    if (res == null || !res.ok || res.body['courses'] is! Map) return;
    final out = <String, int>{};
    (res.body['courses'] as Map).forEach((id, row) {
      if (row is! Map) return;
      final done = row['done'] is Map ? (row['done'] as Map).length : 0;
      final idx = row['doneIdx'] is Map ? (row['doneIdx'] as Map).length : 0;
      out['$id'] = done > idx ? done : idx;
    });
    _doneByCourse = out;
  }

  void clearMine() {
    _mine = const [];
    _doneByCourse = const {};
    _mineLoaded = false;
    _mineError = null;
    notifyListeners();
  }

  Future<void> boot() async {
    await _restoreCache();
    if (autoRefresh) {
      // Fire-and-forget; UI already has sample/cache.
      // ignore: unawaited_futures
      refresh();
    }
  }

  Future<void> refresh() async {
    if (_loading) return;
    _loading = true;
    _error = null;
    notifyListeners();
    try {
      final doc = await _api.fetchCourses();
      if (doc['ok'] == false) {
        throw StateError('${doc['error'] ?? 'catalog unavailable'}');
      }
      _applyDoc(doc);
      _hydrated = true;
      _updatedAt = DateTime.tryParse('${doc['updatedAt'] ?? ''}') ??
          DateTime.now().toUtc();
      await _persistCache(doc);
      await _refreshWebinars();
    } catch (err) {
      _error = err.toString();
      debugPrint('Catalog refresh failed: $err');
    } finally {
      _loading = false;
      notifyListeners();
    }
  }

  Future<void> _refreshWebinars() async {
    try {
      final doc = await _api.fetchWebinars();
      if (doc['ok'] == false) return;
      final rows = doc['webinars'] is List ? doc['webinars'] as List : const [];
      final live = <LiveClass>[];
      for (final raw in rows) {
        if (raw is! Map) continue;
        final row = Map<String, dynamic>.from(raw);
        final title = '${row['title'] ?? ''}'.trim();
        if (title.isEmpty) continue;
        final when = '${row['when'] ?? row['at'] ?? row['startsAt'] ?? ''}'.trim();
        final mentor =
            '${row['host'] ?? row['mentor'] ?? row['instructor'] ?? 'Bizgarh'}'
                .trim();
        final free = row['free'] == true ||
            row['price'] == 0 ||
            row['price'] == '0' ||
            row['price'] == null;
        live.add(
          LiveClass(
            title: title,
            when: when.isEmpty ? 'Schedule TBA' : when,
            mentor: mentor,
            free: free,
            tag: '${row['tag'] ?? row['kind'] ?? 'Webinar'}',
            listPrice: free
                ? 0
                : int.tryParse('${row['price'] ?? row['old'] ?? 999}') ?? 999,
          ),
        );
      }
      // Empty live list from KV is authoritative (site pruned demo webinars).
      _upcomingLive = live;
    } catch (err) {
      debugPrint('Webinar refresh failed: $err');
    }
  }

  Future<void> _restoreCache() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_cacheKey);
      if (raw == null || raw.isEmpty) return;
      final decoded = jsonDecode(raw);
      if (decoded is! Map) return;
      _applyDoc(Map<String, dynamic>.from(decoded));
      _hydrated = true;
      notifyListeners();
    } catch (err) {
      debugPrint('Catalog cache restore failed: $err');
    }
  }

  Future<void> _persistCache(Map<String, dynamic> doc) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final slim = CatalogMerge.slimDocForCache(doc);
      await prefs.setString(_cacheKey, jsonEncode(slim));
    } catch (err) {
      debugPrint('Catalog cache write failed: $err');
    }
  }

  void _applyDoc(Map<String, dynamic> doc) {
    final merged = CatalogMerge.merge(
      seeds: SampleData.courses,
      doc: doc,
      origin: _api.origin,
    );
    if (merged.isEmpty) {
      // Never blank the UI if Control returns an empty public set.
      _courses = List<Course>.from(SampleData.courses);
    } else {
      _courses = merged;
    }
    _mentors = CatalogMerge.mentorsFromCourses(_courses);
  }
}

class _Owned {
  const _Owned(this.courseId, this.at, this.source);

  final String courseId;
  final String at;
  final String source; // purchase | free | test_access | ...
}

class CatalogScope extends InheritedNotifier<CatalogState> {
  const CatalogScope({
    super.key,
    required CatalogState notifier,
    required super.child,
  }) : super(notifier: notifier);

  static CatalogState of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<CatalogScope>();
    assert(scope != null, 'CatalogScope not found');
    return scope!.notifier!;
  }

  static CatalogState read(BuildContext context) {
    final scope = context.getInheritedWidgetOfExactType<CatalogScope>();
    assert(scope != null, 'CatalogScope not found');
    return scope!.notifier!;
  }
}
