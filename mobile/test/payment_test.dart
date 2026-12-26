import 'dart:async';

import 'package:bizgarh_mobile/data/play_store.dart';
import 'package:bizgarh_mobile/data/site_api.dart';
import 'package:bizgarh_mobile/main.dart';
import 'package:bizgarh_mobile/screens/course_detail_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:in_app_purchase/in_app_purchase.dart';
import 'package:shared_preferences/shared_preferences.dart';

class FakeStore implements PlayStore {
  final events = StreamController<List<PurchaseDetails>>.broadcast();
  final accounts = <String>[];
  bool hasProduct = true;
  List<PurchaseDetails> waiting = [];

  @override
  Stream<List<PurchaseDetails>> get updates => events.stream;

  @override
  Future<ProductDetails?> product(String id) async => hasProduct && id == 'course_slingshot'
      ? ProductDetails(id: id, title: 'S', description: '', price: '₹539.00', rawPrice: 539, currencyCode: 'INR')
      : null;

  @override
  Future<bool> buy(ProductDetails product, String accountId) async {
    accounts.add(accountId);
    return true;
  }

  @override
  Future<void> unfinished() async {
    if (waiting.isNotEmpty) events.add(waiting);
  }
}

PurchaseDetails purchase(PurchaseStatus status, [String token = 'tok']) => PurchaseDetails(
      productID: status == PurchaseStatus.canceled ? '' : 'course_slingshot',
      verificationData:
          PurchaseVerificationData(localVerificationData: '', serverVerificationData: token, source: 'google_play'),
      transactionDate: null,
      status: status,
    );

class FakeSite {
  final verified = <Map<String, dynamic>>[];
  SiteResponse? start = const SiteResponse(200, {'ok': true, 'productId': 'course_slingshot', 'accountId': 'acc'});
  List<SiteResponse?> verify = [];
  bool owned = false;

  Future<SiteResponse?> call(String method, String path, Map<String, dynamic>? body) async {
    if (path == '/api/play-purchase') {
      if (body!['action'] == 'start') return start;
      verified.add(body);
      final r = verify.length > 1 ? verify.removeAt(0) : verify.first;
      if (r != null && r.ok) owned = true;
      return r;
    }
    return SiteResponse(200, {
      'ok': true,
      'enrolls': [
        if (owned) {'courseId': 'slingshot', 'at': '2026-12-26T10:00:00Z', 'source': 'purchase'},
      ],
    });
  }
}

const opened = SiteResponse(200, {'ok': true, 'courseId': 'slingshot', 'finished': true});

void main() {
  test('product ids match the server rule', () {
    expect(playProductId('slingshot'), 'course_slingshot');
    expect(playProductId('My-Course'), 'course_my_course');
    expect(playProductId('c-1795518180384'), 'course_c_1795518180384');
  });

  Future<void> settle(WidgetTester t) async {
    for (var i = 0; i < 12; i++) {
      await t.pump(const Duration(milliseconds: 100));
    }
  }

  Future<void> open(WidgetTester t, FakeSite site, FakeStore? store, {bool course = true}) async {
    SharedPreferences.setMockInitialValues({
      'bizgarh_session_email': 'asha@gmail.com',
      'bizgarh_session_name': 'Asha',
      'bizgarh_session_server': true,
    });
    await t.binding.setSurfaceSize(const Size(390, 844));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(BizgarhApp(api: SiteApi(fake: site.call), store: store));
    await settle(t);
    if (!course) return;
    await t.scrollUntilVisible(find.textContaining('Slingshot: The').hitTestable(), 120,
        scrollable: find.byType(Scrollable).first);
    await t.tap(find.textContaining('Slingshot: The').hitTestable().first);
    await settle(t);
    expect(find.byType(CourseDetailScreen), findsOneWidget);
  }

  testWidgets('buys in the app and opens the course', (t) async {
    final site = FakeSite()..verify = [opened];
    final store = FakeStore();
    await open(t, site, store);
    await t.tap(find.text('Buy · ₹539.00'));
    await settle(t);
    expect(store.accounts, ['acc']);
    expect(find.text('Please wait…'), findsOneWidget);
    store.events.add([purchase(PurchaseStatus.purchased)]);
    await settle(t);
    expect(site.verified.single, {'action': 'verify', 'productId': 'course_slingshot', 'purchaseToken': 'tok'});
    expect(find.text('Payment received. Your course is open.'), findsOneWidget);
    expect(find.text('Continue'), findsOneWidget);
    store.events.add([purchase(PurchaseStatus.restored)]);
    await settle(t);
    expect(site.verified, hasLength(1));
    await t.pump(const Duration(seconds: 12));
  });

  testWidgets('cancelled and pending payments do not open the course', (t) async {
    final site = FakeSite()..verify = [opened];
    final store = FakeStore();
    await open(t, site, store);
    for (final (status, text) in [
      (PurchaseStatus.canceled, 'Payment cancelled.'),
      (PurchaseStatus.pending, 'Your payment is pending. The course opens as soon as it is complete.'),
    ]) {
      await t.tap(find.text('Buy · ₹539.00'));
      await settle(t);
      store.events.add([purchase(status)]);
      await settle(t);
      expect(find.text(text), findsOneWidget);
      expect(find.text('Buy · ₹539.00'), findsOneWidget);
    }
    expect(site.verified, isEmpty);
    await t.pump(const Duration(seconds: 12));
  });

  testWidgets('no internet after paying: tries again by itself', (t) async {
    final site = FakeSite()..verify = [null, opened];
    final store = FakeStore();
    await open(t, site, store);
    await t.tap(find.text('Buy · ₹539.00'));
    await settle(t);
    store.events.add([purchase(PurchaseStatus.purchased)]);
    await settle(t);
    expect(find.textContaining('Your payment is safe'), findsOneWidget);
    await t.pump(const Duration(seconds: 5));
    await settle(t);
    expect(site.verified, hasLength(2));
    expect(find.text('Continue'), findsOneWidget);
    await t.pump(const Duration(seconds: 12));
  });

  testWidgets('an unfinished payment opens the course after login', (t) async {
    final site = FakeSite()..verify = [opened];
    final store = FakeStore()..waiting = [purchase(PurchaseStatus.purchased)];
    await open(t, site, store, course: false);
    expect(site.verified, hasLength(1));
    expect(find.text('Payment received. Your course is open.'), findsOneWidget);
    await t.pump(const Duration(seconds: 12));
  });

  testWidgets("another account's purchase stays silent", (t) async {
    final site = FakeSite()
      ..verify = [const SiteResponse(409, {'ok': false, 'code': 'other_account', 'error': 'Different account'})];
    final store = FakeStore()..waiting = [purchase(PurchaseStatus.restored)];
    await open(t, site, store, course: false);
    expect(site.verified, hasLength(1));
    expect(find.byType(SnackBar), findsNothing);
  });

  testWidgets('says so when buying is not set up, and never opens Google', (t) async {
    final site = FakeSite()
      ..start = const SiteResponse(503, {'ok': false, 'code': 'not_ready', 'error': 'Not available yet'});
    final store = FakeStore()..hasProduct = false;
    await open(t, site, store);
    await t.tap(find.text('Buy'));
    await settle(t);
    expect(find.text('Not available yet'), findsOneWidget);
    expect(store.accounts, isEmpty);
    await t.pump(const Duration(seconds: 12));
  });
}
