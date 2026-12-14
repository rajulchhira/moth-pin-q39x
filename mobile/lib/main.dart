import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'data/site_api.dart';
import 'screens/shell.dart';
import 'state/auth_state.dart';
import 'state/catalog_state.dart';
import 'state/profile_state.dart';
import 'theme/app_theme.dart';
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
  const BizgarhApp({super.key, this.api});

  /// Tests pass a fake site; the app uses the real one.
  final SiteApi? api;

  @override
  State<BizgarhApp> createState() => _BizgarhAppState();
}

class _BizgarhAppState extends State<BizgarhApp> {
  late final AuthState _auth = AuthState(signedIn: false, api: widget.api);
  bool _wasSignedIn = false;
  final ProfileState _profile = ProfileState();
  late final CatalogState _catalog;
  bool _booting = true;

  @override
  void initState() {
    super.initState();
    // Widget tests install TestWidgetsFlutterBinding — skip live HTTP there.
    final inTest =
        WidgetsBinding.instance.runtimeType.toString().contains('Test');
    _catalog = CatalogState(autoRefresh: !inTest);
    _boot();
  }

  Future<void> _boot() async {
    await Future.wait([
      _auth.restore(),
      _catalog.boot(),
    ]);
    if (_auth.isSignedIn) {
      _profile.applyAccount(name: _auth.name, email: _auth.email);
    }
    _auth.addListener(_authChanged);
    _authChanged();
    if (mounted) setState(() => _booting = false);
  }

  // Load the learner's own classrooms after sign-in; forget them after sign-out.
  void _authChanged() {
    final now = _auth.isSignedIn;
    if (now == _wasSignedIn) return;
    _wasSignedIn = now;
    if (now) {
      // ignore: unawaited_futures
      _catalog.loadMine(_auth.api);
    } else {
      _catalog.clearMine();
    }
  }

  @override
  void dispose() {
    _auth.removeListener(_authChanged);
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
          child: MaterialApp(
            title: 'Bizgarh',
            debugShowCheckedModeBanner: false,
            theme: light,
            darkTheme: light,
            themeMode: ThemeMode.light,
            home: _booting
                ? const Scaffold(
                    backgroundColor: BgColors.canvas,
                    body: Center(child: CircularProgressIndicator()),
                  )
                : const AppShell(),
            builder: (context, child) {
              return ColoredBox(
                color: BgColors.canvas,
                child: child ?? const SizedBox.shrink(),
              );
            },
          ),
        ),
      ),
    );
  }
}
