import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:flutter/services.dart';

import 'data/play_store.dart';
import 'data/site_api.dart';
import 'screens/auth_screen.dart';
import 'screens/shell.dart';
import 'state/auth_state.dart';
import 'state/catalog_state.dart';
import 'state/payment_state.dart';
import 'state/profile_state.dart';
import 'theme/app_theme.dart';
import 'theme/bg_text.dart';
import 'theme/colors.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();

  FlutterError.onError = (details) {
    FlutterError.presentError(details);
    if (kReleaseMode) {
      debugPrint('FlutterError: ${details.exceptionAsString()}');
    }
  };

  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.dark,
    ),
  );

  runZonedGuarded(
    () => runApp(const BizgarhApp()),
    (error, stack) {
      debugPrint('Uncaught zone error: $error\n$stack');
    },
  );
}

class BizgarhApp extends StatefulWidget {
  const BizgarhApp({super.key, this.api, this.store});

  /// Tests pass a fake site; the app uses the real one.
  final SiteApi? api;

  /// Tests pass a fake Google Play; without one, tests have no store.
  final PlayStore? store;

  @override
  State<BizgarhApp> createState() => _BizgarhAppState();
}

class _BizgarhAppState extends State<BizgarhApp> with WidgetsBindingObserver {
  late final AuthState _auth = AuthState(signedIn: false, api: widget.api);
  bool _wasSignedIn = false;
  final ProfileState _profile = ProfileState();
  late final CatalogState _catalog;
  late final PaymentState _payments;
  final _navigator = GlobalKey<NavigatorState>();
  final _messenger = GlobalKey<ScaffoldMessengerState>();
  bool _booting = true;
  DateTime _catalogAt = DateTime.now();
  Timer? _live;

  @override
  void initState() {
    super.initState();
    // Widget tests install TestWidgetsFlutterBinding — skip live HTTP there.
    final inTest =
        WidgetsBinding.instance.runtimeType.toString().contains('Test');
    _catalog = CatalogState(autoRefresh: !inTest)
      ..onSignedOut = _auth.sessionExpired;
    final onAndroid = !kIsWeb && defaultTargetPlatform == TargetPlatform.android;
    _payments = PaymentState(
      site: _auth.api,
      store: widget.store ?? (onAndroid && !inTest ? GooglePlayStore() : null),
      signedIn: () => _auth.isSignedIn,
      owns: _catalog.owns,
      onOpened: () => _catalog.loadMine(_auth.api),
      onSignedOut: _auth.sessionExpired,
      tell: _tell,
    );
    WidgetsBinding.instance.addObserver(this);
    _boot();
    _watchWebsite();
  }

  /// While the app is open, a change made in Control shows here without a new version of the app.
  void _watchWebsite() {
    _live?.cancel();
    if (_catalog.autoRefresh) {
      _live = Timer.periodic(const Duration(seconds: 30), (_) => _catalog.checkForChanges());
    }
  }

  void _tell(String text) {
    _messenger.currentState
      ?..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          duration: const Duration(seconds: 6),
          content: Text(text, style: bgText(fontWeight: FontWeight.w600, color: Colors.white)),
        ),
      );
  }

  Future<void> _boot() async {
    await Future.wait([
      _auth.restore(),
      _catalog.boot(),
    ]);
    _auth.addListener(_authChanged);
    _authChanged();
    if (mounted) setState(() => _booting = false);
  }

  /// Back in the app, often from buying or watching on the website: show what changed there.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused) _live?.cancel();
    if (state != AppLifecycleState.resumed) return;
    _watchWebsite();
    if (_booting) return;
    if (_auth.isSignedIn) {
      // ignore: unawaited_futures
      _catalog.loadMine(_auth.api);
      // ignore: unawaited_futures
      _payments.checkUnfinished();
    }
    final now = DateTime.now();
    if (_catalog.autoRefresh && now.difference(_catalogAt).inMinutes >= 5) {
      _catalogAt = now;
      // ignore: unawaited_futures
      _catalog.refresh();
    } else if (_catalog.autoRefresh) {
      // ignore: unawaited_futures
      _catalog.checkForChanges();
    }
  }

  // Load the learner's own profile and classrooms after sign-in; forget them after sign-out.
  void _authChanged() {
    final now = _auth.isSignedIn;
    if (now == _wasSignedIn) return;
    _wasSignedIn = now;
    // Nothing opened before stays on top of the login screen, or of the app after login.
    _navigator.currentState?.popUntil((route) => route.isFirst);
    if (now) {
      // ignore: unawaited_futures
      _profile.applyAccount(
        name: _auth.name,
        email: _auth.email,
        phone: _auth.phone,
        createdAt: _auth.createdAt,
      );
      // ignore: unawaited_futures
      _catalog.loadMine(_auth.api).then((_) => _payments.checkUnfinished());
    } else {
      _profile.clearAccount();
      _forgetLessonLogin();
      _catalog.clearMine();
    }
  }

  /// The lesson screen keeps its own copy of the login (cookies).
  Future<void> _forgetLessonLogin() async {
    try {
      await WebViewCookieManager().clearCookies();
    } catch (_) {
      // no lesson was ever opened here; the next one logs in afresh anyway
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _live?.cancel();
    _auth.removeListener(_authChanged);
    _payments.dispose();
    _auth.dispose();
    _profile.dispose();
    _catalog.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // Light theme only — matches www.bizgarh.com (no Theme / dark toggle).
    final light = AppTheme.light();
    return AuthScope(
      notifier: _auth,
      child: ProfileScope(
        notifier: _profile,
        child: CatalogScope(
          notifier: _catalog,
          child: PaymentScope(
            notifier: _payments,
            child: MaterialApp(
            title: 'Bizgarh',
            navigatorKey: _navigator,
            scaffoldMessengerKey: _messenger,
            debugShowCheckedModeBanner: false,
            theme: light,
            darkTheme: light,
            themeMode: ThemeMode.light,
            home: _booting
                ? const Scaffold(
                    backgroundColor: BgColors.canvas,
                    body: Center(child: CircularProgressIndicator()),
                  )
                : const LoginGate(),
            builder: (context, child) {
              return ColoredBox(
                color: BgColors.canvas,
                child: child ?? const SizedBox.shrink(),
              );
            },
          ),
          ),
        ),
      ),
    );
  }
}

/// The app opens only for a signed-in account; everyone else gets the login screen.
class LoginGate extends StatelessWidget {
  const LoginGate({super.key});

  @override
  Widget build(BuildContext context) =>
      AuthScope.of(context).isSignedIn ? const AppShell() : const AuthScreen();
}
