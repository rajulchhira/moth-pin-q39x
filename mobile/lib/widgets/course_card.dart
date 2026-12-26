import 'package:flutter/material.dart';

import '../theme/bg_text.dart';

import '../models/course.dart';
import '../theme/colors.dart';
import 'course_cover_image.dart';

class CourseCover extends StatelessWidget {
  const CourseCover({
    super.key,
    required this.course,
    this.height = 120,
    this.borderRadius = 18,
    this.compactMeta = false,
  });

  final Course course;
  final double height;
  final double borderRadius;
  final bool compactMeta;

  @override
  Widget build(BuildContext context) {
    final colors = course.coverColors.map(Color.new).toList();
    final pad = height <= 110 ? 10.0 : 16.0;
    final titleSize = height <= 110 ? 13.0 : 18.0;
    final showMeta = !compactMeta && height >= 120;
    final hasCover = CourseCoverImage.hasCover(course);

    return ClipRRect(
      borderRadius: BorderRadius.circular(borderRadius),
      child: SizedBox(
        height: height,
        width: double.infinity,
        child: Stack(
          fit: StackFit.expand,
          children: [
            DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors:
                      colors.length == 1 ? [colors.first, colors.first] : colors,
                ),
              ),
            ),
            if (hasCover) CourseCoverImage(course: course),
            if (hasCover)
              const DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [
                      Color(0x66000000),
                      Color(0x00000000),
                      Color(0x99000000),
                    ],
                  ),
                ),
              ),
            Padding(
              padding: EdgeInsets.all(pad),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    course.coverLabel,
                    maxLines: height <= 110 ? 2 : 3,
                    overflow: TextOverflow.ellipsis,
                    style: bgText(
                      color: Colors.white,
                      fontWeight: FontWeight.w800,
                      fontSize: titleSize,
                      height: 1.1,
                      letterSpacing: -0.3,
                    ),
                  ),
                  if (showMeta) ...[
                    const Spacer(),
                    Text(
                      '${course.hours} hrs · ${course.lessons} lessons',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: bgText(
                        color: Colors.white.withOpacity(0.82),
                        fontWeight: FontWeight.w600,
                        fontSize: 12,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class CourseCard extends StatelessWidget {
  const CourseCard({
    super.key,
    required this.course,
    this.compact = false,
    this.onTap,
  });

  final Course course;
  final bool compact;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    if (compact) {
      final body = SizedBox(
        width: 200,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            CourseCover(course: course, height: 100),
            const SizedBox(height: 6),
            Text(
              course.title,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: bgText(
                fontWeight: FontWeight.w800,
                fontSize: 13,
                height: 1.2,
                color: BgColors.inkDeep,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              course.instructor,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: bgText(
                color: BgColors.muted,
                fontWeight: FontWeight.w600,
                fontSize: 11,
              ),
            ),
            const SizedBox(height: 4),
            Row(
              children: [
                const Icon(Icons.star_rounded, size: 14, color: BgColors.gold),
                const SizedBox(width: 2),
                Text(
                  course.rating.toStringAsFixed(1),
                  style: bgText(
                    fontWeight: FontWeight.w800,
                    fontSize: 12,
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  '₹${course.price}',
                  style: bgText(
                    fontWeight: FontWeight.w800,
                    fontSize: 12,
                    color: BgColors.indigo,
                  ),
                ),
              ],
            ),
          ],
        ),
      );
      if (onTap == null) return body;
      return GestureDetector(onTap: onTap, behavior: HitTestBehavior.opaque, child: body);
    }

    final card = Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: BgColors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: BgColors.line),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 96,
            child: CourseCover(
              course: course,
              height: 96,
              borderRadius: 14,
              compactMeta: true,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  course.title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: bgText(
                    fontWeight: FontWeight.w800,
                    fontSize: 15,
                    height: 1.25,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  course.instructor,
                  style: bgText(
                    color: BgColors.muted,
                    fontWeight: FontWeight.w600,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    const Icon(Icons.star_rounded, size: 16, color: BgColors.gold),
                    const SizedBox(width: 2),
                    Expanded(
                      child: Text(
                        [
                          course.rating.toStringAsFixed(1),
                          if (course.learners.isNotEmpty) course.learners,
                        ].join(' · '),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: bgText(
                          fontWeight: FontWeight.w700,
                          fontSize: 12,
                          color: BgColors.muted,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      '₹${course.price}',
                      style: bgText(
                        fontWeight: FontWeight.w800,
                        fontSize: 15,
                        color: BgColors.indigo,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
    if (onTap == null) return card;
    return GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: card,
    );
  }
}

class MentorTile extends StatelessWidget {
  const MentorTile({super.key, required this.mentor});

  final Mentor mentor;

  @override
  Widget build(BuildContext context) {
    final accent = Color(mentor.accent);
    return Container(
      width: 180,
      padding: const EdgeInsets.fromLTRB(12, 12, 12, 10),
      decoration: BoxDecoration(
        color: BgColors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: BgColors.line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          CircleAvatar(
            radius: 20,
            backgroundColor: accent.withOpacity(0.15),
            child: Text(
              mentor.initials,
              style: bgText(
                fontWeight: FontWeight.w800,
                fontSize: 13,
                color: accent,
              ),
            ),
          ),
          const SizedBox(height: 10),
          Text(
            mentor.name,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: bgText(
              fontWeight: FontWeight.w800,
              fontSize: 14,
            ),
          ),
          const SizedBox(height: 4),
          Expanded(
            child: Text(
              mentor.title,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: bgText(
                color: BgColors.muted,
                fontWeight: FontWeight.w600,
                fontSize: 12,
                height: 1.25,
              ),
            ),
          ),
          Text(
            mentor.learners.isEmpty ? '' : '${mentor.learners} learners',
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: bgText(
              fontWeight: FontWeight.w700,
              fontSize: 12,
              color: BgColors.indigo,
            ),
          ),
        ],
      ),
    );
  }
}
