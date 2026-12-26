import 'dart:async';

import 'package:bizgarh_mobile/data/site_api.dart';
import 'package:bizgarh_mobile/main.dart';
import 'package:bizgarh_mobile/screens/lesson_screen.dart';
import 'package:bizgarh_mobile/state/auth_state.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:webview_flutter_platform_interface/webview_flutter_platform_interface.dart';

/// Stands in for Android's page view.
class _Web extends WebViewPlatform {
  final loaded = <String>[];
  int cookiesCleared = 0;
  late _Delegate delegate;
  late void Function(JavaScriptMessage) page;

  @override
  PlatformWebViewController createPlatformWebViewController(PlatformWebViewControllerCreationParams params) =>
      _Controller(params, this);
  @override
  PlatformNavigationDelegate createPlatformNavigationDelegate(PlatformNavigationDelegateCreationParams params) =>
      delegate = _Delegate(params);
  @override
  PlatformWebViewWidget createPlatformWebViewWidget(PlatformWebViewWidgetCreationParams params) => _View(params);
  @override
  PlatformWebViewCookieManager createPlatformCookieManager(PlatformWebViewCookieManagerCreationParams params) =>
      _Cookies(params, this);

  Future<NavigationDecision> go(String url) async =>
      delegate.request(NavigationRequest(url: url, isMainFrame: true));
}

class _Controller extends PlatformWebViewController {
  _Controller(super.params, this.web) : super.implementation();
  final _Web web;
  @override
  Future<void> setJavaScriptMode(JavaScriptMode mode) async {}
  @override
  Future<void> setBackgroundColor(Color color) async {}
  @override
  Future<void> enableZoom(bool enabled) async {}
  @override
  Future<void> addJavaScriptChannel(JavaScriptChannelParams params) async {
    expect(params.name, 'BizgarhApp');
    web.page = params.onMessageReceived;
  }

  @override
  Future<void> setPlatformNavigationDelegate(PlatformNavigationDelegate handler) async {}
  @override
  Future<void> setOnPlatformPermissionRequest(void Function(PlatformWebViewPermissionRequest) onRequest) async {}
  @override
  Future<void> loadRequest(LoadRequestParams params) async => web.loaded.add('${params.uri}');
}

class _Delegate extends PlatformNavigationDelegate {
  _Delegate(super.params) : super.implementation();
  late NavigationRequestCallback request;
  late PageEventCallback finished;
  late WebResourceErrorCallback failed;
  @override
  Future<void> setOnNavigationRequest(NavigationRequestCallback f) async => request = f;
  @override
  Future<void> setOnPageFinished(PageEventCallback f) async => finished = f;
  @override
  Future<void> setOnWebResourceError(WebResourceErrorCallback f) async => failed = f;
}

class _View extends PlatformWebViewWidget {
  _View(super.params) : super.implementation();
  @override
  Widget build(BuildContext context) => const Text('the lesson page');
}

class _Cookies extends PlatformWebViewCookieManager {
  _Cookies(super.params, this.web) : super.implementation();
  final _Web web;
  @override
  Future<bool> clearCookies() async => ++web.cookiesCleared > 0;
}

void main() {
  late _Web web;
  late SiteResponse? ticket;
  late List<String> opened;
  const launcher = MethodChannel('plugins.flutter.io/url_launcher');

  setUp(() {
    WebViewPlatform.instance = web = _Web();
    ticket = const SiteResponse(200, {'ok': true, 'ticket': 'abc.d-e_f'});
    opened = [];
  });

  Future<void> settle(WidgetTester t) async {
    for (var i = 0; i < 12; i++) {
      await t.pump(const Duration(milliseconds: 100));
    }
  }

  Future<void> course(WidgetTester t) async {
    SharedPreferences.setMockInitialValues({
      'bizgarh_session_email': 'asha@gmail.com',
      'bizgarh_session_name': 'Asha',
      'bizgarh_session_server': true,
    });
    final messenger = t.binding.defaultBinaryMessenger;
    messenger.setMockMethodCallHandler(launcher, (c) async {
      opened.add('${(c.arguments as Map)['url']}');
      return true;
    });
    addTearDown(() => messenger.setMockMethodCallHandler(launcher, null));
    await t.binding.setSurfaceSize(const Size(390, 844));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(BizgarhApp(
      api: SiteApi(fake: (method, path, body) async => path == '/api/auth/app-ticket'
          ? ticket
          : const SiteResponse(200, {
              'ok': true,
              'enrolls': [
                {'courseId': 'slingshot', 'at': '2026-12-26T10:00:00Z'},
              ],
            })),
    ));
    await settle(t);
    await t.scrollUntilVisible(find.textContaining('Slingshot: The').hitTestable(), 120,
        scrollable: find.byType(Scrollable).first);
    await t.tap(find.textContaining('Slingshot: The').hitTestable().first);
    await settle(t);
  }

  Future<void> lesson(WidgetTester t) async {
    await course(t);
    await t.tap(find.text('Continue'));
    await settle(t);
    web.delegate.finished('https://www.bizgarh.com/course?id=slingshot');
    await settle(t);
  }

  testWidgets('a lesson opens inside the app, logged in, with the tabs still there', (t) async {
    await lesson(t);
    expect(find.byType(LessonScreen), findsOneWidget);
    expect(find.text('the lesson page'), findsOneWidget);
    expect(web.loaded.single, 'https://www.bizgarh.com/app-lesson#t=abc.d-e_f&course=slingshot');
    expect(opened, isEmpty); // no browser
    expect(find.byType(NavigationBar).hitTestable(), findsOneWidget);

    await t.binding.handlePopRoute();
    await settle(t);
    expect(find.byType(LessonScreen), findsNothing);
    expect(find.text('Continue'), findsOneWidget); // back on the course
    expect(web.loaded.last, 'about:blank'); // and the sound stops
    expect(find.byType(NavigationBar).hitTestable(), findsOneWidget);
  });

  testWidgets('a tab closes the lesson; signing out forgets its login', (t) async {
    await lesson(t);
    await t.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('Profile')));
    await settle(t);
    expect(find.byType(LessonScreen), findsNothing);
    expect(t.widget<NavigationBar>(find.byType(NavigationBar)).selectedIndex, 3);
    await AuthScope.read(t.element(find.byType(NavigationBar))).signOut();
    await settle(t);
    expect(web.cookiesCleared, 1);
    expect(find.text('Welcome back'), findsOneWidget);
  });

  testWidgets('only this course stays on the lesson screen', (t) async {
    await lesson(t);
    const site = 'https://www.bizgarh.com';
    expect(await web.go('$site/course?id=slingshot'), NavigationDecision.navigate);
    expect(await web.go('$site/certificate?course=slingshot'), NavigationDecision.navigate);
    expect(await web.delegate.request(const NavigationRequest(url: 'https://player.vdocipher.com/v2/', isMainFrame: false)),
        NavigationDecision.navigate);
    expect(await web.go('https://t.me/bizgarh'), NavigationDecision.prevent);
    await settle(t);
    expect(opened, ['https://t.me/bizgarh']);
    expect(find.byType(LessonScreen), findsOneWidget);
    // The page's own way out for a phone that cannot play protected video here.
    expect(await web.go('intent://www.bizgarh.com/course?id=slingshot#Intent;end'), NavigationDecision.prevent);
    await settle(t);
    expect(opened.last, '$site/app-lesson#t=abc.d-e_f&course=slingshot');
    expect(await web.go('$site/courses'), NavigationDecision.prevent);
    await settle(t);
    expect(find.byType(LessonScreen), findsNothing);
  });

  testWidgets('a study file is saved on the phone', (t) async {
    const files = MethodChannel('bizgarh/files');
    final calls = <MethodCall>[];
    t.binding.defaultBinaryMessenger.setMockMethodCallHandler(files, (c) async {
      calls.add(c);
      return c.method == 'save' ? 'content://x/1' : true;
    });
    addTearDown(() => t.binding.defaultBinaryMessenger.setMockMethodCallHandler(files, null));
    await lesson(t);
    web.page(const JavaScriptMessage(message: '{"name":"Check List.pdf","data":"data:application/pdf;base64,aGk="}'));
    await settle(t);
    expect(calls.single.arguments, {'name': 'Check List.pdf', 'mime': 'application/pdf', 'bytes': [104, 105]});
    await t.tap(find.text('Open'));
    await settle(t);
    expect(calls.last.arguments, {'uri': 'content://x/1'});
  });

  testWidgets('no internet or an expired login says so', (t) async {
    await course(t);
    for (final (answer, text) in [
      (null, 'No internet connection. Try again.'),
      (const SiteResponse(401, {'ok': false, 'code': 'signed_out'}), AuthState.expiredText),
    ]) {
      ticket = answer;
      await t.tap(find.text('Continue'));
      await settle(t);
      expect(find.text(text), findsOneWidget);
    }
    expect(find.byType(LessonScreen), findsNothing);

    ticket = const SiteResponse(200, {'ok': true, 'ticket': 'new'});
    await t.tap(find.text('Continue'));
    await settle(t);
    web.delegate.failed(const WebResourceError(errorCode: -2, description: 'offline', isForMainFrame: true));
    await settle(t);
    await t.tap(find.text('Try again'));
    await settle(t);
    expect(web.loaded, hasLength(2));
    expect(find.text('the lesson page'), findsOneWidget);
    await t.pump(const Duration(seconds: 6));
  });
}
