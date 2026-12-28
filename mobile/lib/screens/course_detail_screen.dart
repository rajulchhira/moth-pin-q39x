import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../data/sample_data.dart';
import '../models/course.dart';
import '../state/auth_state.dart';
import '../state/catalog_state.dart';
import '../state/payment_state.dart';
import '../theme/bg_text.dart';
import '../theme/colors.dart';
import '../widgets/course_card.dart';
import '../widgets/open_course.dart';
import 'auth_screen.dart';

/// Lightweight classroom page — mirrors site course detail essentials.
class CourseDetailScreen extends StatefulWidget {
  const CourseDetailScreen({super.key, required this.course});

  final Course course;

  @override
  State<CourseDetailScreen> createState() => _CourseDetailScreenState();
}

class _CourseDetailScreenState extends State<CourseDetailScreen> {
  Course get course => widget.course;

  @override
  void initState() {
    super.initState();
    if (course.price > 0) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) PaymentScope.read(context).loadPrice(course.id);
      });
    }
  }

  Future<void> _openCommunity(BuildContext context, CommunityRoom room) async {
    final uri = Uri.tryParse(room.url);
    if (uri == null) return;
    final ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!ok && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Could not open ${room.label}',
            style: bgText(fontWeight: FontWeight.w600),
          ),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = AuthScope.of(context);
    final catalog = CatalogScope.of(context);
    final payments = PaymentScope.of(context);
    final enrolled = auth.isSignedIn
        ? catalog.enrolled().where((e) => e.course.id == course.id).toList(growable: false)
        : const <EnrolledCourse>[];
    final owned = enrolled.isNotEmpty;
    final progress = owned ? enrolled.first.progress : 0.0;
    final free = course.price <= 0;
    // What Google Play will really charge, GST and fees included.
    final playPrice = payments.priceOf(course.id);
    final busy = payments.buying != null;
    final liveRooms =
        course.communityRooms.where((r) => r.live && r.url.isNotEmpty).toList();
    final communityUnlocked = course.communityOpen || owned;
    final learners = catalog.byId(course.id)?.learners ?? course.learners;
    final about = course.description.trim().isNotEmpty
        ? course.description.trim()
        : 'Process and risk for this classroom — replayable lessons, journals, and a clear invalidation rule. Not a tip feed.';

    return Scaffold(
      backgroundColor: BgColors.canvas,
      appBar: AppBar(
        title: Text(
          owned ? 'Classroom' : 'Course',
          style: bgText(fontWeight: FontWeight.w800),
        ),
        backgroundColor: BgColors.canvas,
        surfaceTintColor: Colors.transparent,
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
        children: [
          CourseCover(course: course, height: 168, borderRadius: 20),
          const SizedBox(height: 16),
          Text(
            course.title,
            style: bgText(
              fontWeight: FontWeight.w800,
              fontSize: 24,
              letterSpacing: -0.4,
              height: 1.2,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            'by ${course.instructor}',
            style: bgText(
              fontWeight: FontWeight.w600,
              fontSize: 14,
              color: BgColors.muted,
            ),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 10,
            runSpacing: 8,
            children: [
              _MetaChip(
                icon: Icons.star_rounded,
                label: course.rating.toStringAsFixed(1),
                color: BgColors.gold,
              ),
              if (learners.isNotEmpty)
                _MetaChip(
                  icon: Icons.people_outline_rounded,
                  label: learners,
                ),
              _MetaChip(
                icon: Icons.schedule_rounded,
                label: '${course.hours} hrs · ${course.lessons} lessons',
              ),
              _MetaChip(
                icon: Icons.sell_outlined,
                label: SampleData.libraryLabel(course.category),
              ),
            ],
          ),
          const SizedBox(height: 18),
          Row(
            children: [
              Text(
                !owned && playPrice != null ? playPrice : '₹${course.price}',
                style: bgText(
                  fontWeight: FontWeight.w800,
                  fontSize: 22,
                  color: BgColors.indigo,
                ),
              ),
              const SizedBox(width: 10),
              Text(
                '₹${course.oldPrice}',
                style: bgText(
                  fontWeight: FontWeight.w600,
                  fontSize: 14,
                  color: BgColors.muted,
                  decoration: TextDecoration.lineThrough,
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          FilledButton(
            onPressed: busy && !owned ? null : () async {
              if (!auth.isSignedIn) {
                await openAuthScreen(context);
                return;
              }
              if (!context.mounted) return;
              if (owned || free) {
                await openCourse(context, course.id);
              } else {
                await payments.buy(course.id);
              }
            },
            style: FilledButton.styleFrom(
              backgroundColor: BgColors.indigo,
              disabledBackgroundColor: BgColors.indigo.withOpacity(0.55),
              foregroundColor: Colors.white,
              minimumSize: const Size.fromHeight(48),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(14),
              ),
            ),
            child: Text(
              !auth.isSignedIn
                  ? 'Sign in to enroll'
                  : owned
                      ? (progress >= 1 ? 'Review classroom' : 'Continue')
                      : free
                          ? 'Enroll for free'
                          : busy
                              ? 'Please wait…'
                              : playPrice != null
                                  ? 'Buy · $playPrice'
                                  : 'Buy',
              style: bgText(fontWeight: FontWeight.w800, color: Colors.white),
            ),
          ),
          if (auth.isSignedIn)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(
                owned
                    ? 'You own this course. Lessons open here in the app, already logged in.'
                    : free
                        ? 'Enroll here in the app. You are already logged in.'
                        : 'Pay safely with Google Play. GST and all fees are included in the price shown there.',
                textAlign: TextAlign.center,
                style: bgText(fontWeight: FontWeight.w600, fontSize: 12, color: BgColors.muted),
              ),
            ),
          if (owned) ...[
            const SizedBox(height: 18),
            Text(
              progress >= 1 ? 'Completed' : 'Continue learning',
              style: bgText(fontWeight: FontWeight.w800, fontSize: 16),
            ),
            const SizedBox(height: 8),
            ClipRRect(
              borderRadius: BorderRadius.circular(999),
              child: LinearProgressIndicator(
                value: progress,
                minHeight: 8,
                backgroundColor: BgColors.line,
                valueColor: AlwaysStoppedAnimation(
                  progress >= 1 ? const Color(0xFF16A34A) : BgColors.indigo,
                ),
              ),
            ),
            const SizedBox(height: 8),
            Text(
              enrolled.first.nextLesson,
              style: bgText(
                fontWeight: FontWeight.w600,
                fontSize: 13,
                color: BgColors.muted,
              ),
            ),
          ],
          if (liveRooms.isNotEmpty) ...[
            const SizedBox(height: 22),
            Row(
              children: [
                Text(
                  'Community',
                  style: bgText(fontWeight: FontWeight.w800, fontSize: 16),
                ),
                const Spacer(),
                Text(
                  communityUnlocked
                      ? (owned ? 'Members only' : 'Open')
                      : 'Locked',
                  style: bgText(
                    fontWeight: FontWeight.w700,
                    fontSize: 12,
                    color: communityUnlocked
                        ? const Color(0xFF16A34A)
                        : BgColors.muted,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            if (communityUnlocked)
              for (final room in liveRooms)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: OutlinedButton.icon(
                    onPressed: () => _openCommunity(context, room),
                    icon: Icon(
                      room.id == 'youtube'
                          ? Icons.play_circle_outline_rounded
                          : room.id == 'telegram'
                              ? Icons.send_rounded
                              : Icons.link_rounded,
                      size: 18,
                    ),
                    label: Text(
                      room.label,
                      style: bgText(fontWeight: FontWeight.w700),
                    ),
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size.fromHeight(46),
                      foregroundColor: BgColors.ink,
                      side: BorderSide(color: BgColors.line),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                      ),
                    ),
                  ),
                )
            else
              OutlinedButton.icon(
                onPressed: () {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      content: Text(
                        'Buy this course to unlock the community',
                        style: bgText(fontWeight: FontWeight.w600),
                      ),
                    ),
                  );
                },
                icon: const Icon(Icons.lock_outline_rounded, size: 18),
                label: Text(
                  'Community',
                  style: bgText(fontWeight: FontWeight.w700),
                ),
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size.fromHeight(46),
                  foregroundColor: BgColors.muted,
                  side: BorderSide(color: BgColors.line),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
              ),
          ],
          const SizedBox(height: 22),
          Text(
            about,
            style: bgText(
              fontWeight: FontWeight.w600,
              fontSize: 14,
              height: 1.45,
              color: BgColors.ink,
            ),
          ),
          if (course.learn.isNotEmpty) ...[
            const SizedBox(height: 22),
            Text(
              'What you will learn',
              style: bgText(fontWeight: FontWeight.w800, fontSize: 16),
            ),
            const SizedBox(height: 10),
            for (final point in course.learn)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Icon(
                      Icons.check_circle_rounded,
                      size: 18,
                      color: Color(0xFF16A34A),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        point,
                        style: bgText(
                          fontWeight: FontWeight.w600,
                          fontSize: 13,
                          height: 1.4,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
          ],
        ],
      ),
    );
  }
}

class MentorDetailScreen extends StatelessWidget {
  const MentorDetailScreen({super.key, required this.mentor});

  final Mentor mentor;

  @override
  Widget build(BuildContext context) {
    final catalog = CatalogScope.of(context);
    // The newest copy, so a change in Control shows while this page is open.
    final mentor = catalog.mentors.firstWhere((m) => m.name == this.mentor.name, orElse: () => this.mentor);
    final accent = Color(mentor.accent);
    final years = mentor.years.replaceAll(RegExp(r'^0$'), '');
    final about = [
      if (years.isNotEmpty) RegExp('[a-zA-Z]').hasMatch(years) ? 'Experience: $years' : 'Experience: $years years',
      if (mentor.languages.isNotEmpty) mentor.languages.join(', '),
    ].join(' · ');
    final taught = catalog
        .courses
        .where((c) => c.instructor == mentor.name)
        .toList(growable: false);

    return Scaffold(
      backgroundColor: BgColors.canvas,
      appBar: AppBar(
        title: Text('Mentor', style: bgText(fontWeight: FontWeight.w800)),
        backgroundColor: BgColors.canvas,
        surfaceTintColor: Colors.transparent,
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
        children: [
          Row(
            children: [
              CircleAvatar(
                radius: 36,
                backgroundColor: accent.withOpacity(0.18),
                backgroundImage: mentor.spare,
                foregroundImage: mentor.photo,
                onForegroundImageError: mentor.photo == null ? null : (_, __) {},
                child: mentor.spare == null
                    ? Text(
                        mentor.initials,
                        style: bgText(
                          fontWeight: FontWeight.w800,
                          fontSize: 22,
                          color: accent,
                        ),
                      )
                    : null,
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      mentor.name,
                      style: bgText(
                        fontWeight: FontWeight.w800,
                        fontSize: 22,
                        letterSpacing: -0.3,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      mentor.title,
                      style: bgText(
                        fontWeight: FontWeight.w600,
                        fontSize: 14,
                        color: BgColors.muted,
                      ),
                    ),
                    if (mentor.topRated) ...[
                      const SizedBox(height: 6),
                      Text('★ Top rated mentor', style: bgText(fontWeight: FontWeight.w800, fontSize: 12, color: BgColors.gold)),
                    ],
                    if (mentor.learners.isNotEmpty) ...[
                      const SizedBox(height: 6),
                      Text(
                        '${mentor.learners} learners',
                        style: bgText(
                          fontWeight: FontWeight.w700,
                          fontSize: 13,
                          color: BgColors.indigo,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final tag in mentor.tags)
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: BgColors.white,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: BgColors.line),
                  ),
                  child: Text(
                    tag,
                    style: bgText(fontWeight: FontWeight.w700, fontSize: 12),
                  ),
                ),
            ],
          ),
          if (about.isNotEmpty) ...[
            const SizedBox(height: 16),
            Text(about, style: bgText(fontWeight: FontWeight.w700, fontSize: 13, color: BgColors.muted)),
          ],
          if (mentor.bio.length > 1) ...[
            const SizedBox(height: 10),
            Text(mentor.bio, style: bgText(fontWeight: FontWeight.w600, fontSize: 14, height: 1.5)),
          ],
          const SizedBox(height: 22),
          Text(
            'Classrooms',
            style: bgText(fontWeight: FontWeight.w800, fontSize: 18),
          ),
          const SizedBox(height: 10),
          if (taught.isEmpty)
            Text(
              'No classrooms listed yet.',
              style: bgText(
                fontWeight: FontWeight.w600,
                color: BgColors.muted,
              ),
            )
          else
            ...taught.map(
              (c) => Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: CourseCard(
                  course: c,
                  onTap: () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => CourseDetailScreen(course: c),
                      ),
                    );
                  },
                ),
              ),
            ),
          if (mentor.quote.length > 1 || mentor.pillars.isNotEmpty) ...[
            const SizedBox(height: 22),
            Text('Teaching style', style: bgText(fontWeight: FontWeight.w800, fontSize: 18)),
          ],
          if (mentor.quote.length > 1) ...[
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(color: BgColors.indigoSoft, borderRadius: BorderRadius.circular(16)),
              child: Text(
                mentor.quote,
                style: bgText(fontWeight: FontWeight.w700, fontSize: 14, height: 1.5, color: BgColors.indigoDark),
              ),
            ),
          ],
          for (final (head, line) in mentor.pillars) ...[
            const SizedBox(height: 14),
            if (head.isNotEmpty) Text(head, style: bgText(fontWeight: FontWeight.w800, fontSize: 14)),
            if (line.isNotEmpty)
              Text(line, style: bgText(fontWeight: FontWeight.w600, fontSize: 13, height: 1.45, color: BgColors.muted)),
          ],
        ],
      ),
    );
  }
}

class _MetaChip extends StatelessWidget {
  const _MetaChip({
    required this.icon,
    required this.label,
    this.color,
  });

  final IconData icon;
  final String label;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: BgColors.white,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: BgColors.line),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 15, color: color ?? BgColors.muted),
          const SizedBox(width: 4),
          Text(
            label,
            style: bgText(fontWeight: FontWeight.w700, fontSize: 12),
          ),
        ],
      ),
    );
  }
}
