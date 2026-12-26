import 'package:flutter/material.dart';

import '../state/app_nav.dart';
import 'home_screen.dart';
import 'learning_screen.dart';
import 'profile_screen.dart';
import 'search_screen.dart';

class AppShell extends StatefulWidget {
  const AppShell({super.key});

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  late final AppNav _nav;
  final _pages = GlobalKey<NavigatorState>();
  bool _pageOpen = false;

  @override
  void initState() {
    super.initState();
    _nav = AppNav();
  }

  @override
  void dispose() {
    _nav.dispose();
    super.dispose();
  }

  /// A tab closes whatever was opened over the tabs.
  void _tab(int index) {
    _closePages();
    _nav.goTab(index);
  }

  void _closePages() => _pages.currentState?.popUntil((route) => route.isFirst);

  @override
  Widget build(BuildContext context) {
    return AppNavScope(
      notifier: _nav,
      child: AnimatedBuilder(
        animation: _nav,
        builder: (context, _) {
          // Back closes the open page, then goes to Home; only Back on Home leaves the app.
          return PopScope(
            canPop: _nav.tabIndex == 0 && !_pageOpen,
            onPopInvokedWithResult: (didPop, _) {
              if (didPop) return;
              if (_pageOpen) {
                _pages.currentState?.maybePop();
              } else {
                _nav.goTab(0);
              }
            },
            child: Scaffold(
            // Pages open above the tabs' content, so the tabs stay in reach everywhere.
            body: NotificationListener<NavigationNotification>(
              onNotification: (_) {
                final open = _pages.currentState?.canPop() ?? false;
                if (open != _pageOpen) setState(() => _pageOpen = open);
                // The answer for the whole app comes from the PopScope above.
                return true;
              },
              child: Navigator(
                key: _pages,
                onGenerateRoute: (_) => MaterialPageRoute<void>(builder: (_) => const _Tabs()),
              ),
            ),
            bottomNavigationBar: NavigationBar(
              selectedIndex: _nav.tabIndex,
              onDestinationSelected: _tab,
              destinations: const [
                NavigationDestination(
                  icon: Icon(Icons.home_outlined),
                  selectedIcon: Icon(Icons.home_rounded),
                  label: 'Home',
                ),
                NavigationDestination(
                  icon: Icon(Icons.search_rounded),
                  selectedIcon: Icon(Icons.search_rounded),
                  label: 'Search',
                ),
                NavigationDestination(
                  icon: Icon(Icons.menu_book_outlined),
                  selectedIcon: Icon(Icons.menu_book_rounded),
                  label: 'My Learning',
                ),
                NavigationDestination(
                  icon: Icon(Icons.person_outline_rounded),
                  selectedIcon: Icon(Icons.person_rounded),
                  label: 'Profile',
                ),
              ],
            ),
            ),
          );
        },
      ),
    );
  }
}

class _Tabs extends StatelessWidget {
  const _Tabs();

  @override
  Widget build(BuildContext context) => IndexedStack(
        index: AppNavScope.of(context).tabIndex,
        children: const [
          HomeScreen(),
          SearchScreen(),
          LearningScreen(),
          ProfileScreen(),
        ],
      );
}
