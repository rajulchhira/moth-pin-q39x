import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:in_app_purchase/in_app_purchase.dart';

import '../data/play_store.dart';
import '../data/site_api.dart';

/// Buying a course with Google Play. The course opens only after the site has checked the
/// payment with Google; until then the purchase is sent again on every return to the app.
class PaymentState extends ChangeNotifier {
  PaymentState({
    required this.site,
    required this.store,
    required this.signedIn,
    required this.owns,
    required this.onOpened,
    required this.onSignedOut,
    required this.tell,
    this.retryAfter = const [Duration(seconds: 5), Duration(seconds: 20), Duration(seconds: 60)],
  }) {
    _updates = store?.updates.listen(_onUpdates, onError: (Object _) => _finish());
  }

  static const notAvailable = 'This course cannot be bought in the app yet. Please try again later.';
  static const offline = 'No internet connection. Please try again.';
  static const paymentSafe =
      'Your payment is safe. The course opens as soon as we have confirmed it with Google Play.';

  final SiteApi site;

  /// Null where Google Play does not exist.
  final PlayStore? store;
  final bool Function() signedIn;
  final bool Function(String courseId) owns;
  final Future<void> Function() onOpened;
  final Future<void> Function() onSignedOut;

  /// Shows a short message, whichever screen is open.
  final void Function(String text) tell;
  final List<Duration> retryAfter;

  StreamSubscription<List<PurchaseDetails>>? _updates;
  final Map<String, String> _prices = {};
  final Set<String> _checking = {};
  final Set<String> _done = {};
  final Set<Timer> _timers = {};
  String? _buying;
  bool _closed = false;

  /// The course whose payment is under way, or null.
  String? get buying => _buying;

  /// Google's own price text for this course; null until it is known.
  String? priceOf(String courseId) => _prices[courseId];

  Future<void> loadPrice(String courseId) async {
    if (store == null || _prices.containsKey(courseId)) return;
    try {
      final p = await store!.product(playProductId(courseId));
      if (p == null || _closed) return;
      _prices[courseId] = p.price;
      notifyListeners();
    } catch (_) {
      // Google Play is not reachable: the button still works and says so
    }
  }

  Future<void> buy(String courseId) async {
    if (_buying != null) return;
    if (store == null) return tell(notAvailable);
    _buying = courseId;
    notifyListeners();
    try {
      final res = await site.post('/api/play-purchase', {'action': 'start', 'courseId': courseId});
      if (_closed) return;
      if (res == null) return _finish(offline);
      if (res.status == 401) {
        _finish();
        return onSignedOut();
      }
      if (res.code == 'owned') {
        await onOpened();
        return _finish('You already have this course.');
      }
      final productId = '${res.body['productId'] ?? ''}';
      final accountId = '${res.body['accountId'] ?? ''}';
      if (!res.ok || productId.isEmpty || accountId.isEmpty) return _finish(res.error(notAvailable));
      final product = await store!.product(productId);
      if (product == null) return _finish(notAvailable);
      if (!await store!.buy(product, accountId)) {
        // An earlier payment for this course may still be waiting to be opened.
        _finish('Google Play could not start the payment. Please try again.');
        await checkUnfinished();
      }
    } catch (_) {
      _finish('Google Play could not start the payment. Please try again.');
    }
  }

  /// After login and on every return to the app: opens courses that were paid for but not
  /// confirmed, for example when the phone lost its connection.
  Future<void> checkUnfinished() async {
    if (store == null || !signedIn()) return;
    try {
      await store!.unfinished();
    } catch (_) {
      // tried again next time
    }
    // Google closed its window without an answer: let the learner press Buy again.
    if (_buying != null) {
      _later(const Duration(seconds: 10), () {
        if (_checking.isEmpty) _finish();
      });
    }
  }

  void _onUpdates(List<PurchaseDetails> list) {
    for (final p in list) {
      switch (p.status) {
        case PurchaseStatus.pending:
          _finish('Your payment is pending. The course opens as soon as it is complete.');
        case PurchaseStatus.canceled:
          _finish('Payment cancelled.');
        case PurchaseStatus.error:
          final had = _buying != null;
          _finish(had ? 'The payment did not go through. Please try again.' : null);
          if ((p.error?.message ?? '').contains('itemAlreadyOwned')) {
            // ignore: unawaited_futures
            checkUnfinished();
          }
        case PurchaseStatus.purchased:
        case PurchaseStatus.restored:
          // ignore: unawaited_futures
          _confirm(p.productID, p.verificationData.serverVerificationData, 0);
      }
    }
  }

  Future<void> _confirm(String productId, String token, int tries) async {
    if (_closed || token.isEmpty || !signedIn()) return;
    if (_done.contains(token) || !_checking.add(token)) return;
    SiteResponse? res;
    try {
      res = await site.post(
        '/api/play-purchase',
        {'action': 'verify', 'productId': productId, 'purchaseToken': token},
        timeout: const Duration(seconds: 45),
      );
    } finally {
      _checking.remove(token);
    }
    if (_closed) return;
    final asked = _buying != null; // the learner is waiting on this very payment
    if (res != null && res.ok) {
      final courseId = '${res.body['courseId'] ?? ''}';
      if (res.body['finished'] == true) _done.add(token);
      final isNew = !owns(courseId);
      await onOpened();
      return _finish(asked || isNew ? 'Payment received. Your course is open.' : null);
    }
    if (res == null || res.status >= 500) {
      if (tries < retryAfter.length) {
        _later(retryAfter[tries], () => _confirm(productId, token, tries + 1));
      }
      return _finish(asked ? paymentSafe : null);
    }
    if (res.status == 401) {
      _finish();
      return onSignedOut();
    }
    _finish(asked ? res.error('Google Play could not confirm this payment.') : null);
  }

  void _finish([String? text]) {
    if (_closed) return;
    if (_buying != null) {
      _buying = null;
      notifyListeners();
    }
    if (text != null) tell(text);
  }

  void _later(Duration wait, void Function() run) {
    late final Timer t;
    t = Timer(wait, () {
      _timers.remove(t);
      if (!_closed) run();
    });
    _timers.add(t);
  }

  @override
  void dispose() {
    _closed = true;
    _updates?.cancel();
    for (final t in _timers) {
      t.cancel();
    }
    super.dispose();
  }
}

class PaymentScope extends InheritedNotifier<PaymentState> {
  const PaymentScope({super.key, required PaymentState notifier, required super.child})
      : super(notifier: notifier);

  static PaymentState of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<PaymentScope>()!.notifier!;

  static PaymentState read(BuildContext context) =>
      context.getInheritedWidgetOfExactType<PaymentScope>()!.notifier!;
}
