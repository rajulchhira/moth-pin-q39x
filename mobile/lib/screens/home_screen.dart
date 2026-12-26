import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../data/sample_data.dart';
import '../models/course.dart';
import '../state/app_nav.dart';
import '../state/auth_state.dart';
import '../state/catalog_state.dart';
import '../state/profile_state.dart';
import '../theme/bg_text.dart';
import '../theme/colors.dart';
import '../widgets/auto_marquee.dart';
import '../widgets/brand_mark.dart';
import '../widgets/open_link.dart';
import '../widgets/popular_course_card.dart';
import 'course_detail_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _motion;
  final _scroll = ScrollController();
  final _popularKey = GlobalKey();
  final _liveKey = GlobalKey();

  @override
  void initState() {
    super.initState();
    _motion = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 900),
    )..forward();
    // Web screenshot helper: /?scroll=popular|live
    final demo = Uri.base.queryParameters['scroll'];
    if (demo == 'popular' || demo == 'live') {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _scrollWhenReady(
          demo == 'live' ? HomeAnchor.liveClasses : HomeAnchor.popularCourses,
        );
      });
    }
  }

  Future<void> _scrollWhenReady(HomeAnchor anchor) async {
    for (var i = 0; i < 40; i++) {
      if (!mounted) return;
      if (_scroll.hasClients) {
        await _scrollToAnchor(anchor);
        return;
      }
      await Future<void>.delayed(const Duration(milliseconds: 50));
    }
  }

  @override
  void dispose() {
    _motion.dispose();
    _scroll.dispose();
    super.dispose();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final nav = AppNavScope.of(context);
    final pending = nav.pendingHomeScroll;
    if (pending == null) return;
    nav.clearPendingHomeScroll();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      _scrollWhenReady(pending);
    });
  }

  Future<void> _scrollToAnchor(HomeAnchor anchor) async {
    final key = switch (anchor) {
      HomeAnchor.popularCourses => _popularKey,
      HomeAnchor.liveClasses => _liveKey,
    };

    if (!_scroll.hasClients) return;

    // Walk the scroll extent until the target sliver is built, then pin it.
    for (var step = 0; step < 16; step++) {
      if (!mounted || !_scroll.hasClients) return;
      final max = _scroll.position.maxScrollExtent;
      final next = (180.0 * (step + 1)).clamp(0.0, max);
      await _scroll.animateTo(
        next,
        duration: const Duration(milliseconds: 60),
        curve: Curves.linear,
      );
      if (!mounted) return;
      final ctx = key.currentContext;
      if (ctx != null && ctx.mounted) {
        await Scrollable.ensureVisible(
          ctx,
          duration: const Duration(milliseconds: 360),
          curve: Curves.easeOutCubic,
          alignment: 0.04,
        );
        return;
      }
      if (next >= max && max > 0) break;
    }
  }

  void _openCourse(BuildContext context, Course course) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => CourseDetailScreen(course: course),
      ),
    );
  }

  void _openMentor(BuildContext context, Mentor mentor) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => MentorDetailScreen(mentor: mentor),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final auth = AuthScope.of(context);
    final profile = ProfileScope.of(context);
    final catalog = CatalogScope.of(context);
    final nav = AppNavScope.of(context);
    final popular = catalog.popularCourses();
    final live = catalog.upcomingLive;
    final mentors = catalog.mentors;
    final fade = CurvedAnimation(parent: _motion, curve: Curves.easeOutCubic);
    final slide = Tween<Offset>(
      begin: const Offset(0, 0.06),
      end: Offset.zero,
    ).animate(fade);

    final firstName = profile.name
        .trim()
        .split(RegExp(r'\s+'))
        .where((p) => p.isNotEmpty);
    final welcome = auth.isSignedIn
        ? 'Welcome back, ${firstName.isEmpty ? 'trader' : firstName.first}'
        : 'Welcome!';

    return SafeArea(
      bottom: false,
      child: RefreshIndicator(
        color: BgColors.indigo,
        onRefresh: catalog.refresh,
        child: CustomScrollView(
        controller: _scroll,
        physics: const AlwaysScrollableScrollPhysics(
          parent: BouncingScrollPhysics(),
        ),
        slivers: [
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 10, 20, 4),
              child: Text(
                welcome,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: bgText(
                  fontWeight: FontWeight.w800,
                  fontSize: 22,
                  letterSpacing: -0.4,
                ),
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: FadeTransition(
              opacity: fade,
              child: SlideTransition(
                position: slide,
                child: _HeroBanner(
                  onExploreCourses: () {
                    _scrollWhenReady(HomeAnchor.popularCourses);
                  },
                  onLiveRooms: () {
                    _scrollWhenReady(HomeAnchor.liveClasses);
                  },
                ),
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 24, 20, 12),
              child: Text(
                'Popular Categories',
                style: bgText(
                  fontWeight: FontWeight.w800,
                  fontSize: 20,
                  letterSpacing: -0.3,
                ),
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: LayoutBuilder(
                builder: (context, constraints) {
                  const cols = 3;
                  const gap = 12.0;
                  final tileW =
                      (constraints.maxWidth - gap * (cols - 1)) / cols;
                  final coverH = tileW / PopularCategoryTile.coverAspect;
                  final tileH =
                      coverH + 8 + PopularCategoryTile.labelHeight * textGrowth(context);
                  const cats = SampleData.popularCategories;
                  return Wrap(
                    spacing: gap,
                    runSpacing: 14,
                    children: [
                      for (final cat in cats)
                        SizedBox(
                          width: tileW,
                          height: tileH,
                          child: PopularCategoryTile(
                            category: cat,
                            onTap: () => nav.openLibrary(category: cat.id),
                          ),
                        ),
                    ],
                  );
                },
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: Padding(
              key: _popularKey,
              padding: const EdgeInsets.fromLTRB(20, 28, 20, 10),
              child: Text(
                'Most popular courses',
                style: bgText(
                  fontWeight: FontWeight.w800,
                  fontSize: 20,
                  letterSpacing: -0.3,
                ),
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: AutoMarquee(
              height: PopularCourseCard.heightFor(context),
              itemCount: popular.length,
              itemExtent: PopularCourseCard.cardWidth,
              gap: 14,
              reverse: false,
              pixelsPerSecond: 32,
              itemBuilder: (context, index) {
                return PopularCourseCard(
                  course: popular[index],
                  onTap: () => _openCourse(context, popular[index]),
                );
              },
            ),
          ),
          SliverToBoxAdapter(
            child: Padding(
              key: _liveKey,
              padding: const EdgeInsets.fromLTRB(20, 28, 20, 6),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Flexible(
                        child: Text(
                          'Upcoming live classes',
                          style: bgText(
                            fontWeight: FontWeight.w800,
                            fontSize: 20,
                            letterSpacing: -0.3,
                          ),
                        ),
                      ),
                      if (live.isNotEmpty) const SizedBox(width: 8),
                      if (live.isNotEmpty)
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 3,
                        ),
                        decoration: BoxDecoration(
                          color: BgColors.magenta,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          'LIVE',
                          style: bgText(
                            color: Colors.white,
                            fontWeight: FontWeight.w800,
                            fontSize: 11,
                            letterSpacing: 0.6,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Learn stock market the right way through webinars and mentorship.',
                    style: bgText(
                      fontWeight: FontWeight.w600,
                      fontSize: 13,
                      color: BgColors.muted,
                      height: 1.35,
                    ),
                  ),
                ],
              ),
            ),
          ),
          if (live.isEmpty)
            const SliverToBoxAdapter(child: _NoLiveCard()),
          if (live.isNotEmpty)
            SliverToBoxAdapter(
              child: SizedBox(
                height: LiveWebinarCard.heightFor(context) + 10,
                child: ListView.separated(
                  padding: const EdgeInsets.fromLTRB(20, 10, 20, 0),
                  scrollDirection: Axis.horizontal,
                  itemCount: live.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 14),
                  itemBuilder: (context, index) {
                    final item = live[index];
                    return LiveWebinarCard(
                      item: item,
                      onTap: () => openLink(
                        context,
                        item.id.isEmpty
                            ? '${catalog.origin}/live'
                            : '${catalog.origin}/webinar?id=${Uri.encodeComponent(item.id)}',
                      ),
                    );
                  },
                ),
              ),
            ),
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 28, 20, 10),
              child: Text(
                'Learn from Stock Market Experts',
                style: bgText(
                  fontWeight: FontWeight.w800,
                  fontSize: 20,
                  letterSpacing: -0.3,
                ),
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: AutoMarquee(
              height: 252,
              itemCount: mentors.length,
              itemExtent: 168,
              gap: 14,
              reverse: true,
              pixelsPerSecond: 26,
              itemBuilder: (context, index) {
                final mentor = mentors[index];
                return ExpertPortraitCard(
                  mentor: mentor,
                  onTap: () => _openMentor(context, mentor),
                );
              },
            ),
          ),
          const SliverToBoxAdapter(child: SizedBox(height: 28)),
        ],
      ),
      ),
    );
  }
}

class _HeroBanner extends StatefulWidget {
  const _HeroBanner({
    required this.onExploreCourses,
    required this.onLiveRooms,
  });

  final VoidCallback onExploreCourses;
  final VoidCallback onLiveRooms;

  @override
  State<_HeroBanner> createState() => _HeroBannerState();
}

class _HeroBannerState extends State<_HeroBanner>
    with SingleTickerProviderStateMixin {
  late final AnimationController _drift;

  @override
  void initState() {
    super.initState();
    _drift = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1600),
    )..forward();
  }

  @override
  void dispose() {
    _drift.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = CurvedAnimation(parent: _drift, curve: Curves.easeOutCubic);
    return AnimatedBuilder(
      animation: t,
      builder: (context, child) {
        final v = t.value;
        return Container(
          margin: const EdgeInsets.fromLTRB(16, 8, 16, 0),
          constraints: const BoxConstraints(minHeight: 196),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(28),
            gradient: BgColors.heroGradient,
            boxShadow: [
              BoxShadow(
                color: BgColors.indigo.withOpacity(0.18 + v * 0.1),
                blurRadius: 24 + v * 8,
                offset: const Offset(0, 14),
              ),
            ],
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(28),
            child: Stack(
              children: [
                Positioned(
                  right: -48 + v * 18,
                  top: -36,
                  child: IgnorePointer(
                    child: Container(
                      width: 144,
                      height: 144,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: BgColors.magenta.withOpacity(0.22),
                      ),
                    ),
                  ),
                ),
                Positioned(
                  left: -20,
                  bottom: -50,
                  child: IgnorePointer(
                    child: Container(
                      width: 126,
                      height: 126,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: Colors.white.withOpacity(0.06),
                      ),
                    ),
                  ),
                ),
                child!,
              ],
            ),
          ),
        );
      },
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 18, 20, 18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            const BrandMark(size: 32, light: true),
            const SizedBox(height: 14),
            Text(
              'Learn from the journey of Nifty',
              style: bgText(
                color: Colors.white,
                fontWeight: FontWeight.w800,
                fontSize: 24,
                height: 1.15,
                letterSpacing: -0.6,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Process and risk — not a tip feed. Courses, live desks, and mentorship for Indian traders.',
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: bgText(
                color: Colors.white.withOpacity(0.86),
                fontWeight: FontWeight.w600,
                fontSize: 13,
                height: 1.4,
              ),
            ),
            const SizedBox(height: 14),
            Wrap(
              spacing: 10,
              runSpacing: 8,
              children: [
                _HeroCta(
                  label: 'Explore courses',
                  filled: true,
                  onTap: widget.onExploreCourses,
                ),
                _HeroCta(
                  label: 'Live rooms',
                  filled: false,
                  onTap: widget.onLiveRooms,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _HeroCta extends StatelessWidget {
  const _HeroCta({
    required this.label,
    required this.filled,
    required this.onTap,
  });

  final String label;
  final bool filled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(12);
    if (filled) {
      return FilledButton(
        onPressed: onTap,
        style: FilledButton.styleFrom(
          backgroundColor: Colors.white,
          foregroundColor: BgColors.indigoDark,
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          minimumSize: const Size(0, 0),
          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
          shape: RoundedRectangleBorder(borderRadius: radius),
        ),
        child: Text(
          label,
          style: bgText(
            fontWeight: FontWeight.w800,
            fontSize: 12,
            color: BgColors.indigoDark,
          ),
        ),
      );
    }
    return OutlinedButton(
      onPressed: onTap,
      style: OutlinedButton.styleFrom(
        foregroundColor: Colors.white,
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        minimumSize: const Size(0, 0),
        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
        side: BorderSide(color: Colors.white.withOpacity(0.28)),
        backgroundColor: Colors.white.withOpacity(0.12),
        shape: RoundedRectangleBorder(borderRadius: radius),
      ),
      child: Text(
        label,
        style: bgText(
          fontWeight: FontWeight.w800,
          fontSize: 12,
          color: Colors.white,
        ),
      ),
    );
  }
}

/// Shown when no live class is scheduled: points to the channel where new ones are announced.
class _NoLiveCard extends StatelessWidget {
  const _NoLiveCard();

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: BgColors.white,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: BgColors.line),
        ),
        child: Row(
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: BgColors.indigoSoft,
                borderRadius: BorderRadius.circular(12),
              ),
              child: const Icon(Icons.event_available_rounded, color: BgColors.indigo),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'No live class scheduled right now',
                    style: bgText(fontWeight: FontWeight.w800, fontSize: 14),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    'New sessions are announced first on our Telegram channel.',
                    style: bgText(fontWeight: FontWeight.w600, fontSize: 12, color: BgColors.muted, height: 1.35),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            TextButton(
              onPressed: () => launchUrl(
                Uri.parse('https://t.me/bizgarh'),
                mode: LaunchMode.externalApplication,
              ),
              child: Text(
                'Join',
                style: bgText(fontWeight: FontWeight.w800, color: BgColors.indigo),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
