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
  static const _expertsKey = 'bizgarh.catalog.experts.v1';
  static const _countsKey = 'bizgarh.catalog.learnerCounts.v1';

  static const _taughtKey = 'bizgarh.catalog.learnersTaught.v1';

  /// Starting figures, used until the site's own (`taught`, with the learner counts) are here:
  /// `base` is what showed when `from` learners were enrolled; each one after that adds one.
  Map<String, ({int base, int from})> _learnersTaught = const {
    'rehan-khan': (base: 480012, from: 12),
    'anand-basu': (base: 2003104, from: 0),
    'sheliee-soni': (base: 105010, from: 0),
  };

  final CatalogApi _api;
  final bool autoRefresh;

  List<Course> _courses = List<Course>.from(SampleData.courses);
  List<Mentor> _mentors = List<Mentor>.from(SampleData.mentors);
  // The team's instructor pages, by name in small letters, and who of them is shown without a course.
  Map<String, Mentor> _pages = const {};
  List<Mentor> _experts = const [];
  String _pagesText = '';
  // What the website's lists looked like when they were last loaded.
  String? _seenVersion;
  List<LiveClass> _upcomingLive = List<LiveClass>.from(SampleData.upcomingLive);
  bool _loading = false;
  bool _hydrated = false;

  // The signed-in learner's own classrooms, from the site (what they bought or were given).
  List<_Owned> _mine = const [];
  Map<String, int> _doneByCourse = const {};
  bool _mineLoading = false;
  bool _mineLoaded = false;
  String? _mineError;
  // Goes up when the account changes: an answer for the previous one is then ignored.
  int _mineTurn = 0;

  /// Called when the site says this login is no longer valid.
  Future<void> Function()? onSignedOut;

  // Learners per course from the site; null until they were loaded once on this phone.
  Map<String, int>? _counts;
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
      // Popular shows the whole public list, like Most popular courses on Home.
      final catOk = category == 'all' || category == 'trending' || c.category == category;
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
    final turn = _mineTurn;
    var expired = false;
    _mineLoading = true;
    _mineError = null;
    notifyListeners();
    try {
      final res = await site.post('/api/catalog/commerce', {'action': 'my_enrolls'});
      if (turn != _mineTurn) return;
      if (res == null) {
        _mineError = 'No internet connection. Pull down to try again.';
        return;
      }
      if (res.status == 401) {
        _mineError = 'Your login has expired. Please log in again.';
        expired = true;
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
      await _loadProgress(site, turn);
    } finally {
      if (turn == _mineTurn) {
        _mineLoading = false;
        notifyListeners();
        if (expired) await onSignedOut?.call();
      }
    }
  }

  Future<void> _loadProgress(SiteApi site, int turn) async {
    final res = await site.get('/api/progress');
    if (turn != _mineTurn) return;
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
    _mineTurn += 1;
    _mineLoading = false;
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

  /// Loads everything again when something was changed in Control since the last time.
  Future<void> checkForChanges() async {
    if (_loading) return;
    final now = await _version();
    if (now != null && now != _seenVersion) await refresh();
  }

  Future<String?> _version() async {
    try {
      final doc = await _api.fetchVersion();
      final v = '${doc['version'] ?? ''}';
      return doc['ok'] == true && v.isNotEmpty ? v : null;
    } catch (_) {
      return null;
    }
  }

  Future<void> refresh() async {
    if (_loading) return;
    _loading = true;
    _error = null;
    notifyListeners();
    try {
      final version = _version();
      final doc = await _api.fetchCourses();
      if (doc['ok'] == false) {
        throw StateError('${doc['error'] ?? 'catalog unavailable'}');
      }
      _applyDoc(doc);
      _hydrated = true;
      _updatedAt = DateTime.tryParse('${doc['updatedAt'] ?? ''}') ??
          DateTime.now().toUtc();
      await _persistCache(doc);
      final done = await Future.wait([_refreshWebinars(), _refreshCounts(), _refreshExperts()]);
      // Something did not load: ask again next time.
      final seen = await version;
      if (!done.contains(false)) _seenVersion = seen;
    } catch (err) {
      _error = err.toString();
      debugPrint('Catalog refresh failed: $err');
    } finally {
      _loading = false;
      notifyListeners();
    }
  }

  Future<bool> _refreshCounts() async {
    try {
      final doc = await _api.fetchLearnerCounts();
      if (doc['ok'] == false || doc['counts'] is! Map) return true;
      _counts = _readCounts(doc['counts'] as Map);
      _readTaught(doc['taught']);
      _applyCounts();
      final prefs = await SharedPreferences.getInstance();
      if (doc['taught'] is Map) await prefs.setString(_taughtKey, jsonEncode(doc['taught']));
      await prefs.setString(_countsKey, jsonEncode(_counts));
      return true;
    } catch (err) {
      debugPrint('Learner counts refresh failed: $err');
      return true; // only figures; the next refresh brings them
    }
  }

  Future<bool> _refreshExperts() async {
    try {
      final docs = await Future.wait([_api.fetchInstructors(), _api.fetchStaff()]);
      if (docs.any((d) => d['ok'] == false)) return false;
      final text = jsonEncode(CatalogMerge.expertRows(docs[0], docs[1]));
      if (text == _pagesText) return true;
      _useExperts(text);
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_expertsKey, text);
      return true;
    } catch (err) {
      debugPrint('Experts refresh failed: $err');
      return false;
    }
  }

  void _useExperts(String text) {
    final rows = (jsonDecode(text) as List).cast<Map>();
    final all = [for (final r in rows) (CatalogMerge.mentorFromRow(r, _api.origin), r['expert'] == true)];
    _pagesText = text;
    _pages = {for (final (m, _) in all) m.name.toLowerCase(): m};
    _experts = [for (final (m, shown) in all) if (shown) m];
    _applyCounts();
  }

  void _readTaught(Object? raw) {
    if (raw is! Map) return;
    int number(Object? v) => v is num ? v.toInt() : 0;
    _learnersTaught = {
      for (final e in raw.entries)
        if (e.value is Map) '${e.key}': (base: number(e.value['base']), from: number(e.value['from'])),
    };
  }

  static Map<String, int> _readCounts(Map raw) => {
        for (final e in raw.entries) '${e.key}': int.tryParse('${e.value}') ?? 0,
      };

  /// 15000 -> 15,000 and 200200 -> 2,00,200, the way the website writes them.
  static String formatCount(int n) {
    final s = '$n';
    if (s.length <= 3) return s;
    final head = s.substring(0, s.length - 3).replaceAllMapped(
          RegExp(r'\B(?=(\d{2})+$)'),
          (_) => ',',
        );
    return '$head,${s.substring(s.length - 3)}';
  }

  int _learnersOf(Course c) => (_counts?[c.id] ?? 0) + c.offlineLearners;

  /// Puts the live learner figures on the courses and instructors, as the website does.
  void _applyCounts() {
    _courses = [
      for (final c in _courses)
        c.copyWith(
          learners: _learnersOf(c) > 0
              ? formatCount(_learnersOf(c))
              : _counts == null
                  ? ''
                  : 'New',
        ),
    ];
    final teaching = CatalogMerge.mentorsFromCourses(_courses);
    final names = {for (final m in teaching) m.name.trim().toLowerCase()};
    _mentors = [
      for (final m in [...teaching, ..._experts.where((m) => names.add(m.name.trim().toLowerCase()))])
        m.copyWith(learners: _taughtBy(m.name), page: _pages[m.name.trim().toLowerCase()]),
    ];
  }

  String _taughtBy(String name) {
    final theirs = _courses.where((c) => c.instructor == name);
    final start = _learnersTaught[name.trim().toLowerCase().replaceAll(RegExp('[^a-z0-9]+'), '-')];
    if (start != null) {
      final live = theirs.fold<int>(0, (n, c) => n + (_counts?[c.id] ?? 0));
      final more = live > start.from ? live - start.from : 0;
      return '${formatCount(start.base + more)}+';
    }
    final total = theirs.fold<int>(0, (n, c) => n + _learnersOf(c));
    return total > 0 ? formatCount(total) : '';
  }

  Future<bool> _refreshWebinars() async {
    try {
      final doc = await _api.fetchWebinars();
      if (doc['ok'] == false) return false;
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
            id: '${row['id'] ?? ''}'.trim(),
            title: title,
            when: when.isEmpty ? 'Schedule TBA' : when,
            mentor: mentor,
            free: free,
            tag: '${row['tag'] ?? row['kind'] ?? 'Webinar'}',
            listPrice: free
                ? (int.tryParse('${row['old'] ?? 0}') ?? 0)
                : int.tryParse('${row['price'] ?? row['old'] ?? 999}') ?? 999,
          ),
        );
      }
      // Empty live list from KV is authoritative (site pruned demo webinars).
      _upcomingLive = live;
      return true;
    } catch (err) {
      debugPrint('Webinar refresh failed: $err');
      return false;
    }
  }

  Future<void> _restoreCache() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      _readTaught(jsonDecode(prefs.getString(_taughtKey) ?? 'null'));
      final counts = jsonDecode(prefs.getString(_countsKey) ?? 'null');
      if (counts is Map) {
        _counts = _readCounts(counts);
        _applyCounts();
      }
      final experts = prefs.getString(_expertsKey);
      if (experts != null) _useExperts(experts);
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
    _applyCounts();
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
