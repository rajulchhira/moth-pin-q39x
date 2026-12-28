import 'dart:io';

import 'package:bizgarh_mobile/app_version.dart';
import 'package:bizgarh_mobile/data/catalog_api.dart';
import 'package:bizgarh_mobile/data/site_api.dart';
import 'package:bizgarh_mobile/main.dart';
import 'package:bizgarh_mobile/models/course.dart';
import 'package:bizgarh_mobile/screens/course_detail_screen.dart';
import 'package:bizgarh_mobile/state/auth_state.dart';
import 'package:bizgarh_mobile/state/catalog_state.dart';
import 'package:bizgarh_mobile/widgets/auto_marquee.dart';
import 'package:bizgarh_mobile/widgets/popular_course_card.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

const _email = 'asha@gmail.com';
const _saved = <String, Object>{
  'bizgarh_session_email': _email,
  'bizgarh_session_name': 'Asha Rao',
  'bizgarh_session_server': true,
};
const _expired = SiteResponse(401, {'ok': false, 'code': 'signed_out', 'error': 'Please log in again.'});

/// Answers like the site; change [owned], [offline] or [expired] while the app is open.
class _Site {
  bool owned = true;
  bool offline = false;
  bool expired = false;
  final calls = <String>[];
  final sent = <String, Map<String, dynamic>?>{};

  late final SiteApi api = SiteApi(fake: (method, path, body) async {
    calls.add(path);
    sent[path] = body;
    if (offline) return null;
    if (expired && path != '/api/auth/login' && path != '/api/auth/logout') return _expired;
    return switch (path) {
      '/api/auth/login' => const SiteResponse(200, {
          'ok': true,
          'user': {'name': 'Asha Rao', 'email': _email, 'phone': '+919876543210', 'createdAt': '2026-08-02T10:00:00.000Z'},
        }),
      '/api/catalog/commerce' => SiteResponse(200, {
          'ok': true,
          'enrolls': [
            if (owned) {'courseId': 'slingshot', 'at': '2026-08-12T11:00:00.000Z'},
          ],
        }),
      '/api/progress' => const SiteResponse(200, {'ok': true, 'courses': {}}),
      _ => const SiteResponse(200, {'ok': true}),
    };
  });
}

Future<void> _settle(WidgetTester t) async {
  for (var i = 0; i < 25; i++) {
    await t.pump(const Duration(milliseconds: 100));
  }
}

Future<void> _open(WidgetTester t, _Site site, {bool signedIn = true, Size size = const Size(390, 844), double text = 1, bool keep = false}) async {
  if (!keep) SharedPreferences.setMockInitialValues(signedIn ? {..._saved} : {});
  await t.binding.setSurfaceSize(size);
  t.platformDispatcher.textScaleFactorTestValue = text;
  addTearDown(() {
    t.binding.setSurfaceSize(null);
    t.platformDispatcher.clearTextScaleFactorTestValue();
  });
  await t.pumpWidget(BizgarhApp(key: UniqueKey(), api: site.api));
  await _settle(t);
}

Future<void> _tap(WidgetTester t, String text) async {
  await t.ensureVisible(find.text(text).last);
  await t.pump();
  await t.tap(find.text(text).last);
  await _settle(t);
}

Future<void> _tab(WidgetTester t, String name) async {
  await t.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text(name)));
  await _settle(t);
}

/// Account deletion is at the end of Edit Profile.
Future<void> _openDelete(WidgetTester t) async {
  await _tap(t, 'Edit Profile');
  await t.dragUntilVisible(find.text('Delete account'), find.byType(ListView).last, const Offset(0, -250));
  await _settle(t);
  await _tap(t, 'Delete account');
}

Future<void> _saveProfile(WidgetTester t) async {
  await t.dragUntilVisible(find.text('Save changes'), find.byType(ListView).last, const Offset(0, -250));
  // The list takes no taps while it is still moving.
  await _settle(t);
  await _tap(t, 'Save changes');
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUpAll(() async {
    // The app's own font: the test font is much wider.
    final font = FontLoader('Nunito');
    for (final w in ['SemiBold', 'Bold', 'ExtraBold']) {
      font.addFont(rootBundle.load('assets/fonts/Nunito-$w.ttf'));
    }
    await font.load();
  });

  test('Profile shows the version in pubspec.yaml', () {
    final line = File('pubspec.yaml').readAsLinesSync().firstWhere((l) => l.startsWith('version:'));
    expect(line.split(':').last.trim().split('+').first, appVersion);
  });

  testWidgets('Profile is saved on the account and on the phone', (t) async {
    final site = _Site();
    await _open(t, site);
    await _tab(t, 'Profile');
    expect(find.text('Bizgarh mobile · v$appVersion ($appBuild)', skipOffstage: false), findsOneWidget);
    await _tap(t, 'Edit Profile');
    await t.enterText(find.byType(TextField).at(0), 'Asha Verma');
    await t.enterText(find.byType(TextField).at(1), '9876543210');
    await _saveProfile(t);
    expect(site.sent['/api/auth/profile'], {'name': 'Asha Verma', 'phone': '9876543210'});
    expect(find.text('Profile saved'), findsOneWidget);

    await _open(t, _Site(), keep: true); // the app is opened again
    expect(find.text('Welcome back, Asha'), findsOneWidget);
    await _tab(t, 'Profile');
    expect(find.text('Asha Verma'), findsOneWidget);
    await _tap(t, 'Edit Profile');
    expect(find.text('9876543210'), findsOneWidget);
  });

  testWidgets('Offline, the profile is not called saved', (t) async {
    final site = _Site();
    await _open(t, site);
    await _tab(t, 'Profile');
    await _tap(t, 'Edit Profile');
    site.offline = true;
    await _saveProfile(t);
    expect(find.text('Profile saved'), findsNothing);
    expect(find.textContaining('No internet connection'), findsOneWidget);
  });

  testWidgets('A course bought on the website shows on coming back', (t) async {
    final site = _Site()..owned = false;
    await _open(t, site);
    await _tab(t, 'Search');
    await t.tap(find.text('Slingshot: The 5-Minute Trading Edge').hitTestable().first);
    await _settle(t);
    expect(find.text('Buy'), findsOneWidget);
    site.owned = true;
    for (final s in [
      AppLifecycleState.inactive,
      AppLifecycleState.hidden,
      AppLifecycleState.paused,
      AppLifecycleState.hidden,
      AppLifecycleState.inactive,
      AppLifecycleState.resumed,
    ]) {
      t.binding.handleAppLifecycleStateChanged(s);
    }
    await _settle(t);
    expect(find.text('Continue'), findsOneWidget);
  });

  testWidgets('An expired login goes to the login screen and says why', (t) async {
    final site = _Site()..expired = true;
    await _open(t, site);
    expect(find.byType(NavigationBar), findsNothing);
    expect(find.text(AuthState.expiredText), findsOneWidget);

    site.expired = false;
    await t.enterText(find.byType(TextField).at(0), _email);
    await t.enterText(find.byType(TextField).at(1), 'secret123');
    await t.ensureVisible(find.widgetWithText(FilledButton, 'Login'));
    await t.tap(find.widgetWithText(FilledButton, 'Login'));
    await _settle(t);
    expect(find.byType(NavigationBar), findsOneWidget);
    await _tab(t, 'Profile');
    expect(find.text('Joined Aug 2026'), findsOneWidget);
  });

  testWidgets('Without internet the login stays, and purchases do not claim to be empty', (t) async {
    final site = _Site()..offline = true;
    await _open(t, site);
    expect(find.byType(NavigationBar), findsOneWidget);
    await _tab(t, 'Profile');
    expect(find.textContaining('Joined'), findsNothing);
    await _tap(t, 'My Purchases');
    expect(find.text('No purchases yet'), findsNothing);
    site.offline = false;
    await _tap(t, 'Try again');
    expect(find.text('Slingshot: The 5-Minute Trading Edge'), findsWidgets);
  });

  test('An answer for the previous account is ignored', () async {
    SharedPreferences.setMockInitialValues({});
    final catalog = CatalogState(autoRefresh: false);
    final site = _Site();
    final load = catalog.loadMine(site.api);
    catalog.clearMine();
    await load;
    expect(catalog.owns('slingshot'), isFalse);
    await catalog.loadMine(site.api);
    expect(catalog.owns('slingshot'), isTrue);
  });

  testWidgets('Account deletion is asked for from inside the app', (t) async {
    final site = _Site();
    await _open(t, site);
    await _tab(t, 'Profile');
    expect(find.text('Sign out', skipOffstage: false), findsOneWidget);
    expect(find.text('Delete account', skipOffstage: false), findsNothing);
    await _openDelete(t);
    await t.enterText(find.byType(TextField).first, '9876543210');
    await _tap(t, 'Request account deletion');
    expect(site.calls, isNot(contains('/api/support')));
    await _tap(t, 'Send request');
    final sent = site.sent['/api/support']!;
    expect(sent['email'], _email);
    expect(sent['whatsapp'], '+919876543210');
    expect(sent['message'], contains('full account deletion'));
    expect(find.text('Request sent'), findsOneWidget);
  });

  testWidgets('An instructor page shows what is set in Control', (t) async {
    final catalog = CatalogState(
      autoRefresh: false,
      api: CatalogApi(getJson: (p) async => switch (p) {
            '/api/catalog/instructors' => {
                'ok': true,
                'edits': {
                  'a': {
                    'name': 'Anand Basu',
                    'email': 'a@x.in',
                    'hidden': false,
                    'title': 'Full Time Trader',
                    'years': '17+',
                    'languages': ['Hindi', 'English'],
                    'bio': 'Trading since 2009.',
                    'quote': 'Size the risk.',
                    'topRated': true,
                    'pillars': [
                      {'t': 'Risk on paper', 'd': 'Before the first click.'},
                    ],
                  },
                },
              },
            '/api/catalog/staff' => {
                'ok': true,
                'roster': [
                  {'email': 'a@x.in', 'role': 'subadmin', 'status': 'active'},
                ],
              },
            _ => {'ok': true},
          }),
    );
    SharedPreferences.setMockInitialValues({});
    await catalog.refresh();
    t.view.physicalSize = const Size(360, 1600);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    await t.pumpWidget(CatalogScope(
      notifier: catalog,
      child: MaterialApp(home: MentorDetailScreen(mentor: catalog.mentors.firstWhere((m) => m.name == 'Anand Basu'))),
    ));
    for (final text in ['Experience: 17+ years · Hindi, English', 'Trading since 2009.', 'Size the risk.', 'Risk on paper', 'Before the first click.', '★ Top rated mentor']) {
      expect(find.text(text), findsOneWidget, reason: text);
    }
  });

  testWidgets('Experts that arrive later join the moving row', (t) async {
    Widget row(int n) => MaterialApp(
          home: AutoMarquee(height: 100, itemCount: n, itemExtent: 168, itemBuilder: (_, i) => Text('Expert $i')),
        );
    double at() => t.state<ScrollableState>(find.byType(Scrollable).first).position.pixels;
    Future<void> run() async {
      for (var i = 0; i < 30; i++) {
        await t.pump(const Duration(milliseconds: 20));
      }
    }

    await t.pumpWidget(row(1));
    await run();
    expect(at(), 0);
    await t.pumpWidget(row(4));
    await t.pump();
    final before = at();
    await run();
    expect(at(), greaterThan(before));
    await t.pumpWidget(row(1));
    await run();
    expect(at(), 0);
  });

  testWidgets('Raise a ticket sends it to the desk', (t) async {
    final site = _Site();
    await _open(t, site);
    await _tab(t, 'Profile');
    await _tap(t, 'Help & FAQs');
    await _tap(t, 'Raise a ticket?');
    await t.enterText(find.byType(TextField).at(0), '9876543210');
    await t.enterText(find.byType(TextField).at(1), 'Video is not playing');
    await _tap(t, 'Send ticket');
    expect(site.sent['/api/support']!['message'], 'Video is not playing');
    expect(find.text('Ticket sent'), findsOneWidget);
  });

  testWidgets('Policies have no placeholder page', (t) async {
    final opened = <String>[];
    const channel = MethodChannel('plugins.flutter.io/url_launcher');
    t.binding.defaultBinaryMessenger.setMockMethodCallHandler(channel, (c) async {
      opened.add('${(c.arguments as Map)['url']}');
      return true;
    });
    await _open(t, _Site());
    await _tab(t, 'Profile');
    await _tap(t, 'About Us');
    await t.drag(find.byType(ListView).last, const Offset(0, -600));
    await _settle(t);
    await _tap(t, 'Refund Policy');
    expect(find.textContaining('mobile sample'), findsNothing);
    expect(find.text('Refund Policy'), findsOneWidget);
    expect(opened, contains('https://www.bizgarh.com/refund'));
    t.binding.defaultBinaryMessenger.setMockMethodCallHandler(channel, null);
  });

  testWidgets('Back goes to Home, or to login, before leaving the app', (t) async {
    final left = <String>[];
    t.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (c) async {
      if (c.method == 'SystemNavigator.pop') left.add(c.method);
      return null;
    });
    await _open(t, _Site());
    await _tab(t, 'Search');
    await t.binding.handlePopRoute();
    await _settle(t);
    expect(left, isEmpty);
    expect(t.widget<NavigationBar>(find.byType(NavigationBar)).selectedIndex, 0);
    await t.binding.handlePopRoute();
    expect(left, hasLength(1));

    left.clear();
    await _open(t, _Site(), signedIn: false);
    await _tap(t, 'Forgot password?');
    await t.enterText(find.byType(TextField).first, 'wrong@gmail.com');
    await _tap(t, 'Send code');
    expect(find.text('Check your email'), findsOneWidget);
    await _tap(t, 'Change email');
    expect(find.text('wrong@gmail.com'), findsOneWidget);
    await t.binding.handlePopRoute();
    await _settle(t);
    expect(find.text('Welcome back'), findsOneWidget);
    expect(left, isEmpty);
    t.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, null);
  });

  test('Learner figures match the website; Popular is not empty', () async {
    SharedPreferences.setMockInitialValues({});
    Map<String, dynamic> answer(String path) => switch (path) {
          '/api/catalog/courses' => {
              'ok': true,
              'extras': [
                {'id': 'x1', 'title': 'New course', 'instructor': 'Someone', 'learners': '0'},
                {'id': 'x2', 'title': 'Old batch', 'instructor': 'Anand Basu', 'offlineLearners': '1,250'},
              ],
            },
          '/api/catalog/commerce' => {'ok': true, 'counts': {'slingshot': 13, 'x2': 4}},
          _ => {
              'ok': true,
              'webinars': [
                {'id': 'w9', 'title': 'Free class', 'free': true},
              ],
            },
        };
    final catalog = CatalogState(api: CatalogApi(getJson: (p) async => answer(p)), autoRefresh: false);
    expect(catalog.byId('slingshot')!.learners, '');
    await catalog.refresh();
    expect(catalog.byId('slingshot')!.learners, '13');
    expect(catalog.byId('x1')!.learners, 'New');
    expect(catalog.byId('x2')!.learners, '1,254');
    expect({for (final m in catalog.mentors) m.name: m.learners}, {
      'Rehan Khan': '4,80,013+',
      'Someone': '',
      'Anand Basu': '20,03,108+',
    });
    expect(catalog.search(query: '', category: 'trending'), hasLength(3));
    expect(catalog.upcomingLive.single.listPrice, 0);
    expect(catalog.upcomingLive.single.id, 'w9');

    final next = CatalogState(autoRefresh: false); // the figures are kept for the next start
    await next.boot();
    expect(next.byId('slingshot')!.learners, '13');
  });

  testWidgets('A live class card opens the class, also with large text', (t) async {
    t.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
    var taps = 0;
    await t.pumpWidget(MaterialApp(
      home: Center(
        child: LiveWebinarCard(
          item: const LiveClass(
            id: 'w9',
            title: 'A long live class title that needs more than one line',
            when: 'Sunday 7 PM',
            mentor: 'Rehan Khan',
            listPrice: 0,
          ),
          onTap: () => taps++,
        ),
      ),
    ));
    await t.tap(find.byType(LiveWebinarCard));
    expect(taps, 1);
    expect(find.text('FREE'), findsOneWidget);
    expect(find.text('₹0'), findsNothing);
  });

  test('Experts are the ones the website shows, course or not', () async {
    SharedPreferences.setMockInitialValues({});
    Map<String, dynamic> edit(String name, {Object? hidden = false, String photo = ''}) =>
        {'name': name, 'email': '${name.split(' ').first.toLowerCase()}@x.in', 'hidden': hidden, 'title': 'Full Time Trader', 'photo': photo};
    Map<String, dynamic> person(String mail, {String role = 'subadmin', String status = 'active', bool expert = false}) =>
        {'email': '$mail@x.in', 'role': role, 'status': status, 'showAsExpert': expert};
    var version = 'one';
    var anandTitle = 'Full Time Trader';
    final asked = <String>[];
    final catalog = CatalogState(
      autoRefresh: false,
      api: CatalogApi(getJson: (p) async {
        asked.add(p);
        return switch (p) {
            '/api/catalog/version' => {'ok': true, 'version': version},
            '/api/catalog/instructors' => {
                'ok': true,
                'edits': {
                  'a': edit('Rehan Khan', photo: '/img/new.jpg'),
                  'b': {...edit('Anand Basu', photo: 'data:image/png;base64,aGk='), 'title': anandTitle},
                  'c': edit('Hidden Person', hidden: true),
                  'd': edit('Ticked Later', hidden: true, photo: '/img/a.png'),
                  'e': edit('Suspended One'),
                  'f': edit('Editor One'),
                  'g': edit('Nobody Known'),
                },
              },
            '/api/catalog/staff' => {
                'ok': true,
                'roster': [
                  person('rehan'), person('anand'), person('hidden'), person('ticked', expert: true),
                  person('suspended', status: 'suspended'), person('editor', role: 'editor'),
                ],
              },
            _ => {'ok': true},
          };
      }),
    );
    await catalog.refresh();
    expect([for (final m in catalog.mentors) m.name], ['Rehan Khan', 'Anand Basu', 'Ticked Later']);
    final [rehan, anand, later] = catalog.mentors;
    // Changed in Control: shown instead of the picture that came with the app.
    expect((rehan.photo! as NetworkImage).url, 'https://www.bizgarh.com/img/new.jpg');
    expect(rehan.title, 'Full Time Trader');
    expect(anand.learners, '20,03,104+');
    expect(anand.title, 'Full Time Trader');
    expect(anand.photo, isA<MemoryImage>());
    expect((later.photo! as NetworkImage).url, 'https://www.bizgarh.com/img/a.png');

    // The site's own starting figures count, so they can change without a new app.
    final figures = CatalogState(
      autoRefresh: false,
      api: CatalogApi(getJson: (p) async => p == '/api/catalog/commerce'
          ? {'ok': true, 'counts': {'slingshot': 7}, 'taught': {'rehan-khan': {'base': 900, 'from': 5}}}
          : {'ok': true}),
    );
    await figures.refresh();
    expect(figures.mentors.first.learners, '902+');
    SharedPreferences.setMockInitialValues({});
    await catalog.refresh();

    // Nothing changed on the website: only the short question is asked.
    asked.clear();
    await catalog.checkForChanges();
    expect(asked, ['/api/catalog/version']);
    // Changed in Control: the app shows it without a new version of the app.
    version = 'two';
    anandTitle = 'Head trader';
    await catalog.checkForChanges();
    expect(catalog.mentors[1].title, 'Head trader');

    // The next start shows them at once, before the internet answers.
    final next = CatalogState(autoRefresh: false, api: CatalogApi(getJson: (_) async => throw 'offline'));
    await next.boot();
    expect([for (final m in next.mentors) m.name], ['Rehan Khan', 'Anand Basu', 'Ticked Later']);
  });

  for (final (size, text) in [(const Size(320, 640), 1.0), (const Size(360, 740), 1.3), (const Size(360, 740), 2.0)]) {
    testWidgets('Nothing is cut off at ${size.width.toInt()} wide, text x$text', (t) async {
      await _open(t, _Site(), signedIn: false, size: size, text: text);
      await _open(t, _Site(), size: size, text: text);
      await t.drag(find.byType(CustomScrollView), const Offset(0, -700));
      await _settle(t);
      for (final tab in ['Search', 'My Learning', 'Profile']) {
        await _tab(t, tab);
      }
      await _openDelete(t);
      expect(find.text('Request account deletion', skipOffstage: false), findsOneWidget);
      await t.binding.handlePopRoute();
      await _settle(t);
      await t.binding.handlePopRoute();
      await _settle(t);
      await _tab(t, 'Search');
      await t.tap(find.text('Slingshot: The 5-Minute Trading Edge').hitTestable().first);
      await _settle(t);
      expect(find.text('Classroom'), findsOneWidget);
      // A cut-off layout is reported as an error and fails this test.
    });
  }
}
