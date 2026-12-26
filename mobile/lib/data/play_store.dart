import 'package:in_app_purchase/in_app_purchase.dart';

/// Google Play Billing, the part the app uses. Tests put their own store here.
abstract class PlayStore {
  Stream<List<PurchaseDetails>> get updates;

  /// The course as set up in Play Console, with the price Google will charge; null when missing.
  Future<ProductDetails?> product(String productId);

  /// Opens Google's payment window. The result arrives on [updates].
  Future<bool> buy(ProductDetails product, String accountId);

  /// Sends paid purchases that were not finished yet to [updates] again.
  Future<void> unfinished();
}

class GooglePlayStore implements PlayStore {
  InAppPurchase get _iap => InAppPurchase.instance;

  @override
  Stream<List<PurchaseDetails>> get updates => _iap.purchaseStream;

  @override
  Future<ProductDetails?> product(String productId) async {
    if (!await _iap.isAvailable()) return null;
    final found = await _iap.queryProductDetails({productId});
    for (final p in found.productDetails) {
      if (p.id == productId) return p;
    }
    return null;
  }

  // The site finishes ("consumes") the purchase after it has opened the course, never the app.
  @override
  Future<bool> buy(ProductDetails product, String accountId) => _iap.buyConsumable(
        purchaseParam: PurchaseParam(productDetails: product, applicationUserName: accountId),
        autoConsume: false,
      );

  @override
  Future<void> unfinished() => _iap.restorePurchases();
}

/// Same rule as playProductId in functions/_shared/play.js.
String playProductId(String courseId) =>
    'course_${courseId.trim().toLowerCase().replaceAll(RegExp(r'[^a-z0-9_.]+'), '_')}';
