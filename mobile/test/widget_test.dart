import 'package:bizgarh_mobile/data/site_api.dart';
import 'package:bizgarh_mobile/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

const _email = 'learner@gmail.com';
const _password = 'secret123';

/// A stand-in for www.bizgarh.com: one learner who owns Slingshot with [lessonsDone] finished.
SiteApi fakeSite({int lessonsDone = 2, List<String>? calls}) {
  return SiteApi(fake: (method, path, body) async {
    calls?.add('$method $path');
    switch (path) {
      case '/api/auth/login':
        final ok = body?['email'] == _email && body?['password'] == _password;
        return ok
            ? const SiteResponse(200, {'ok': true, 'user': {'name': 'Ritesh Kulkarni', 'email': _email}})
            : const SiteResponse(401, {'ok': false, 'code': 'invalid_credentials', 'error': 'Incorrect email or password.'});
      case '/api/auth/staff-login':
        return const SiteResponse(401, {'ok': false, 'code': 'invalid'});
      case '/api/auth/send-otp':
        return const SiteResponse(200, {'ok': true, 'sent': true});
      case '/api/auth/verify-otp':
        return body?['code'] == '123456'
            ? SiteResponse(200, {'ok': true, 'verified': true, 'purpose': body?['purpose'], if (body?['purpose'] == 'reset') 'resetToken': 'tok'})
            : const SiteResponse(400, {'ok': false, 'code': 'otp_invalid', 'error': 'Incorrect verification code. 4 attempts left.'});
      case '/api/auth/register':
        return SiteResponse(200, {'ok': true, 'user': {'name': body?['name'], 'email': body?['email']}});
      case '/api/catalog/commerce':
        return const SiteResponse(200, {
          'ok': true,
          'enrolls': [
            {'courseId': 'slingshot', 'at': '2026-08-12T11:00:00.000Z', 'source': 'purchase'},
          ],
          'courseIds': ['slingshot'],
        });
      case '/api/progress':
        return SiteResponse(200, {
          'ok': true,
          'courses': {
            'slingshot': {'done': {for (var i = 0; i < lessonsDone; i++) 'l$i': '2026-08-12'}},
          },
        });
      case '/api/auth/logout':
        return const SiteResponse(200, {'ok': true});
    }
    return const SiteResponse(404, {'ok': false});
  });
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
  });

  Future<void> pumpApp(WidgetTester tester, {SiteApi? site}) async {
    await tester.binding.setSurfaceSize(const Size(390, 844));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(BizgarhApp(api: site ?? fakeSite()));
    await tester.pump();
    // Boot + restore session
    await tester.pump(const Duration(milliseconds: 200));
    await tester.pump(const Duration(milliseconds: 1700));
  }

  /// Logs in on the first screen; ends on Profile, or on Home with [openProfile] false.
  Future<void> signInDemo(WidgetTester tester, {bool openProfile = true}) async {
    expect(find.text('Welcome back'), findsOneWidget);
    final fields = find.byType(TextField);
    expect(fields, findsWidgets);
    expect(find.text('Continue with Google'), findsOneWidget);
    await tester.enterText(fields.at(0), _email);
    await tester.enterText(fields.at(1), _password);
    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Login'));
    await tester.tap(find.widgetWithText(FilledButton, 'Login'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 600));
    await tester.pump(const Duration(milliseconds: 1700));
    expect(find.text('Welcome back, Ritesh'), findsOneWidget);
    if (!openProfile) return;
    await tester.tap(find.text('Profile'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('Ritesh Kulkarni'), findsWidgets);
  }

  testWidgets('Signed out, the app shows only the login screen', (tester) async {
    await pumpApp(tester);
    expect(find.text('Welcome back'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'Login'), findsOneWidget);
    expect(find.byType(NavigationBar), findsNothing);
    expect(find.text('Popular Categories'), findsNothing);
    expect(find.byType(BackButton), findsNothing);
  });

  testWidgets('Sign out goes back to the login screen', (tester) async {
    await pumpApp(tester);
    await signInDemo(tester);
    await tester.ensureVisible(find.text('Sign out'));
    await tester.pump();
    await tester.tap(find.text('Sign out'));
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('Welcome back'), findsOneWidget);
    expect(find.byType(NavigationBar), findsNothing);
  });

  testWidgets('A saved login opens the app directly', (tester) async {
    SharedPreferences.setMockInitialValues({
      'bizgarh_session_email': _email,
      'bizgarh_session_name': 'Ritesh Kulkarni',
      'bizgarh_session_server': true,
    });
    await pumpApp(tester);
    expect(find.byType(NavigationBar), findsOneWidget);
    expect(find.text('Welcome back, Ritesh'), findsOneWidget);
  });

  testWidgets('Bizgarh shell shows Home brand and bottom tabs', (tester) async {
    await pumpApp(tester);
    await signInDemo(tester, openProfile: false);

    expect(find.text('Bizgarh'), findsWidgets);
    expect(find.textContaining('Learn from the journey'), findsOneWidget);
    expect(find.text('Popular Categories'), findsOneWidget);
    expect(find.text('Stock Market Investing'), findsOneWidget);
    expect(find.text('Option Trading'), findsOneWidget);
    expect(find.text('Stock Market Basics'), findsOneWidget);
    expect(find.text('Technical Analysis'), findsOneWidget);
    expect(find.text('Crypto'), findsOneWidget);
    expect(find.text('Trading Strategies'), findsOneWidget);
    expect(find.text('Mentorship'), findsNothing);
    expect(find.text('NISM'), findsNothing);
    expect(find.text('Algo Trading'), findsNothing);

    await tester.drag(find.byType(CustomScrollView), const Offset(0, -700));
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('Most popular courses'), findsOneWidget);
    expect(find.text('Upcoming live classes'), findsOneWidget);
    // No webinar scheduled: an honest empty card, not a LIVE badge over nothing.
    expect(find.text('LIVE'), findsNothing);
    expect(find.text('No live class scheduled right now'), findsOneWidget);
    expect(find.text('Gap & Go for Nifty Options'), findsNothing);
    expect(find.text('Learn from Stock Market Experts'), findsOneWidget);
    expect(find.text('Home'), findsOneWidget);
    expect(find.text('Search'), findsOneWidget);
    expect(find.text('My Learning'), findsWidgets);
    expect(find.text('Profile'), findsOneWidget);

    await tester.tap(find.text('Search'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('Courses, mentors, options…'), findsOneWidget);
    expect(find.text('Course library'), findsOneWidget);

    await tester.tap(find.text('My Learning').last);
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.textContaining('signed out'), findsNothing);

    await tester.tap(find.text('Profile'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('Settings'), findsOneWidget);
    expect(find.text('Saved item'), findsNothing);
    expect(find.text('Frequently asked questions'), findsNothing);
    expect(find.text('Help & FAQs'), findsOneWidget);
    expect(find.text('Sign in'), findsNothing);
  });

  testWidgets('Login with demo credentials opens signed-in profile',
      (tester) async {
    await pumpApp(tester);
    await signInDemo(tester);
    expect(find.text('Sign out'), findsOneWidget);
  });

  testWidgets('Hero Explore courses scrolls to Most popular courses',
      (tester) async {
    await pumpApp(tester);
    await signInDemo(tester, openProfile: false);

    await tester.tap(find.text('Explore courses'));
    await tester.pump();
    for (var i = 0; i < 40; i++) {
      await tester.pump(const Duration(milliseconds: 50));
      if (find.text('Most popular courses').evaluate().isNotEmpty) break;
    }

    expect(find.text('Most popular courses'), findsOneWidget);
    final popular = tester.getRect(find.text('Most popular courses'));
    expect(popular.top, lessThan(820));
    expect(popular.top, greaterThan(-40));
  });

  testWidgets('Hero Live rooms scrolls to Upcoming live classes',
      (tester) async {
    await pumpApp(tester);
    await signInDemo(tester, openProfile: false);

    await tester.tap(find.text('Live rooms'));
    await tester.pump();
    for (var i = 0; i < 50; i++) {
      await tester.pump(const Duration(milliseconds: 50));
      if (find.text('Upcoming live classes').evaluate().isNotEmpty) break;
    }

    expect(find.text('Upcoming live classes'), findsOneWidget);
    final live = tester.getRect(find.text('Upcoming live classes'));
    expect(live.top, lessThan(820));
    expect(live.top, greaterThan(-40));
  });

  testWidgets('Search shows Slingshot as the only classroom', (tester) async {
    await pumpApp(tester);
    await signInDemo(tester, openProfile: false);
    await tester.tap(find.text('Search'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('Courses, mentors, options…'), findsOneWidget);
    expect(find.text('Slingshot: The 5-Minute Trading Edge'), findsWidgets);
    expect(find.text('Intraday Breakout Blueprint'), findsNothing);
    expect(find.text('Options from Zero'), findsNothing);
  });

  testWidgets('Search course card opens classroom detail', (tester) async {
    await pumpApp(tester);
    await signInDemo(tester);
    await tester.tap(find.text('Search'));
    await tester.pump(const Duration(milliseconds: 300));
    final course =
        find.text('Slingshot: The 5-Minute Trading Edge').hitTestable();
    expect(course, findsOneWidget);
    await tester.tap(course);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('Classroom'), findsOneWidget);
    expect(find.text('Continue'), findsOneWidget);
  });

  testWidgets('Profile My certificates opens completed classroom',
      (tester) async {
    await pumpApp(tester, site: fakeSite(lessonsDone: 99));
    await signInDemo(tester);
    await tester.tap(find.text('My certificates').hitTestable());
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('Download'), findsOneWidget);
    expect(
      find.text('Slingshot: The 5-Minute Trading Edge').hitTestable(),
      findsOneWidget,
    );
  });

  testWidgets('Profile purchases list what the account really owns', (tester) async {
    await pumpApp(tester);
    await signInDemo(tester);
    expect(find.text('Edit Profile'), findsOneWidget);
    await tester.tap(find.text('My Purchases').hitTestable());
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    await tester.tap(
      find.text('Slingshot: The 5-Minute Trading Edge').hitTestable().first,
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('TXNDEMOSLING01'), findsNothing);
    expect(find.text('Date'), findsOneWidget);
    expect(find.text('12 Aug 2026'), findsOneWidget);
    expect(find.text('Active'), findsOneWidget);
  });

  testWidgets('Edit Profile shows dd-mm-yyyy DOB and no retired fields',
      (tester) async {
    await pumpApp(tester);
    await signInDemo(tester);
    await tester.tap(find.text('Edit Profile').hitTestable());
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('Account info'), findsOneWidget);
    expect(find.text('dd-mm-yyyy'), findsOneWidget);
    expect(find.text('Male'), findsOneWidget);
    expect(find.text('Female'), findsOneWidget);
    expect(find.text('Prefer not to say'), findsNothing);
    expect(find.text('Interested in'), findsNothing);
    expect(find.text('Experience in the market'), findsNothing);
    expect(find.textContaining('Theme'), findsNothing);
  });

  testWidgets('Profile Help & FAQs opens FAQ list', (tester) async {
    await pumpApp(tester);
    await signInDemo(tester);
    await tester.tap(find.text('Help & FAQs').hitTestable());
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('Do I need an account?'), findsOneWidget);
  });

  testWidgets('Wrong password shows the error and stays signed out', (tester) async {
    await pumpApp(tester);
    final fields = find.byType(TextField);
    await tester.enterText(fields.at(0), _email);
    await tester.enterText(fields.at(1), 'nope');
    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Login'));
    await tester.tap(find.widgetWithText(FilledButton, 'Login'));
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('Wrong email or password'), findsOneWidget);
    expect(find.text('Welcome back'), findsOneWidget);
  });

  testWidgets('Create account sends a real email code and never shows it on screen',
      (tester) async {
    final calls = <String>[];
    await pumpApp(tester, site: fakeSite(calls: calls));
    await tester.ensureVisible(find.text('Create account'));
    await tester.pump();
    await tester.tap(find.text('Create account'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('Invite / affiliate code'), findsNothing);
    final fields = find.byType(TextField);
    await tester.enterText(fields.at(0), 'Asha Rao');
    await tester.enterText(fields.at(1), 'asha@outlook.com');
    await tester.enterText(fields.at(2), 'pass1234');
    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Send code to my email'));
    await tester.tap(find.widgetWithText(FilledButton, 'Send code to my email'));
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('Check your email'), findsOneWidget);
    expect(find.text('Gmail · Inbox'), findsNothing);
    expect(calls, contains('POST /api/auth/send-otp'));

    await tester.enterText(find.byType(TextField).first, '000000');
    await tester.tap(find.widgetWithText(FilledButton, 'Verify & continue'));
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.textContaining('Incorrect verification code'), findsOneWidget);

    await tester.enterText(find.byType(TextField).first, '123456');
    await tester.tap(find.widgetWithText(FilledButton, 'Verify & continue'));
    await tester.pump(const Duration(milliseconds: 600));
    expect(calls, contains('POST /api/auth/register'));
    await tester.pump(const Duration(milliseconds: 1700));
    await tester.tap(find.text('Profile'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('Asha Rao'), findsWidgets);
    expect(find.text('Sign out'), findsOneWidget);
  });

  testWidgets('My Learning shows the classroom the account owns, with real progress',
      (tester) async {
    await pumpApp(tester);
    await signInDemo(tester);
    await tester.tap(find.text('My Learning').last);
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('Slingshot: The 5-Minute Trading Edge'), findsWidgets);
    expect(find.textContaining('lesson 3 of'), findsWidgets);
  });
}
