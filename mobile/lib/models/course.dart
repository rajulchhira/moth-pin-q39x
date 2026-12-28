import 'package:flutter/widgets.dart';

class CommunityRoom {
  const CommunityRoom({
    required this.id,
    required this.label,
    required this.url,
    this.live = true,
  });

  final String id;
  final String label;
  final String url;
  final bool live;
}

class Course {
  const Course({
    required this.id,
    required this.title,
    required this.instructor,
    required this.learners,
    required this.rating,
    required this.price,
    required this.oldPrice,
    required this.category,
    required this.hours,
    required this.lessons,
    required this.coverLabel,
    required this.coverColors,
    this.coverImageAsset,
    this.coverImageUrl,
    this.description = '',
    this.learn = const <String>[],
    this.languages = const <String>['English', 'Hindi'],
    this.communityOpen = false,
    this.communityRooms = const <CommunityRoom>[],
    this.offlineLearners = 0,
  });

  final String id;
  final String title;
  final String instructor;
  /// Ready to show: '1,204', 'New', or '' while the live figure is not known yet.
  final String learners;
  final double rating;
  final int price;
  final int oldPrice;
  final String category;
  final String hours;
  final int lessons;
  final String coverLabel;
  final List<int> coverColors;
  /// Bundled banner asset (offline seed).
  final String? coverImageAsset;
  /// Live catalog banner — https, `/api/media/…`, or `data:` URI from Control.
  final String? coverImageUrl;
  /// Public about copy — mirrors live `/api/catalog/courses` edit.
  final String description;
  /// “What you will learn” bullets from live catalog.
  final List<String> learn;
  /// Display order for language chips; first entry is the Original track.
  final List<String> languages;
  /// When true, Community links open without purchase (live Slingshot seed).
  final bool communityOpen;
  final List<CommunityRoom> communityRooms;
  /// Learners who joined before the course was online (set in Control).
  final int offlineLearners;

  /// Original classroom language (first chip), matching web `courseLangs`.
  String get originalLanguage =>
      languages.isNotEmpty ? languages.first : 'English';

  Course copyWith({
    String? id,
    String? title,
    String? instructor,
    String? learners,
    double? rating,
    int? price,
    int? oldPrice,
    String? category,
    String? hours,
    int? lessons,
    String? coverLabel,
    List<int>? coverColors,
    String? coverImageAsset,
    String? coverImageUrl,
    bool clearCoverImageUrl = false,
    String? description,
    List<String>? learn,
    List<String>? languages,
    bool? communityOpen,
    List<CommunityRoom>? communityRooms,
  }) {
    return Course(
      id: id ?? this.id,
      title: title ?? this.title,
      instructor: instructor ?? this.instructor,
      learners: learners ?? this.learners,
      rating: rating ?? this.rating,
      price: price ?? this.price,
      oldPrice: oldPrice ?? this.oldPrice,
      category: category ?? this.category,
      hours: hours ?? this.hours,
      lessons: lessons ?? this.lessons,
      coverLabel: coverLabel ?? this.coverLabel,
      coverColors: coverColors ?? this.coverColors,
      coverImageAsset: coverImageAsset ?? this.coverImageAsset,
      coverImageUrl:
          clearCoverImageUrl ? null : (coverImageUrl ?? this.coverImageUrl),
      description: description ?? this.description,
      learn: learn ?? this.learn,
      languages: languages ?? this.languages,
      communityOpen: communityOpen ?? this.communityOpen,
      communityRooms: communityRooms ?? this.communityRooms,
      offlineLearners: offlineLearners,
    );
  }
}

class EnrolledCourse {
  const EnrolledCourse({
    required this.course,
    required this.progress,
    required this.nextLesson,
    required this.status,
    this.txnId,
    this.orderId,
    this.purchasedAt,
    this.amount,
    this.paymentMethod,
  });

  final Course course;
  final double progress;
  final String nextLesson;
  final String status;
  /// Purchase detail — mirrors website My Purchases expand panel.
  final String? txnId;
  final String? orderId;
  /// ISO-8601 purchase timestamp.
  final String? purchasedAt;
  final int? amount;
  final String? paymentMethod;
}

class Mentor {
  const Mentor({
    required this.name,
    required this.title,
    required this.tags,
    required this.learners,
    required this.initials,
    required this.accent,
    this.photoAsset,
    this.photo,
    this.bio = '',
    this.years = '',
    this.languages = const [],
    this.quote = '',
    this.pillars = const [],
    this.topRated = false,
  });

  Mentor copyWith({required String learners, Mentor? page}) => Mentor(
        name: name,
        title: page?.title ?? title,
        tags: page?.tags ?? tags,
        learners: learners,
        initials: initials,
        accent: accent,
        photoAsset: photoAsset,
        photo: page?.photo ?? photo,
        bio: page?.bio ?? bio,
        years: page?.years ?? years,
        languages: page?.languages ?? languages,
        quote: page?.quote ?? quote,
        pillars: page?.pillars ?? pillars,
        topRated: page?.topRated ?? topRated,
      );

  /// The picture that came with the app, for when [photo] is missing or cannot load.
  ImageProvider? get spare => photoAsset != null ? AssetImage(photoAsset!) : null;

  final String name;
  final String title;
  final List<String> tags;
  /// Learners taught, ready to show; '' when there is nothing to show yet.
  final String learners;
  final String initials;
  final int accent;
  final String? photoAsset;
  /// As set in Control.
  final ImageProvider? photo;
  final String bio;
  final String years;
  final List<String> languages;
  final String quote;
  /// How they teach: a heading and a line each.
  final List<(String, String)> pillars;
  final bool topRated;
}

class PopularCategory {
  const PopularCategory({
    required this.id,
    required this.title,
    required this.kind,
    this.badge,
  });

  final String id;
  final String title;
  /// Icon style key used by [CategoryGlyph].
  final String kind;
  final String? badge;
}

class SampleUser {
  const SampleUser({
    required this.name,
    required this.email,
    required this.city,
    required this.joined,
    required this.initials,
  });

  final String name;
  final String email;
  final String city;
  final String joined;
  final String initials;
}


class CourseMenuItem {
  const CourseMenuItem({
    required this.id,
    required this.title,
    required this.desc,
    required this.accent,
  });

  final String id;
  final String title;
  final String desc;
  final int accent;
}

class LiveClass {
  const LiveClass({
    required this.title,
    required this.when,
    required this.mentor,
    this.free = true,
    this.tag = 'Webinar',
    this.listPrice = 999,
    this.id = '',
    this.coverColors = const [0xFF0B1220, 0xFF1E1B4B, 0xFF4F46E5],
  });

  final String title;
  final String when;
  final String mentor;
  final bool free;
  final String tag;
  final int listPrice;
  /// Webinar id on the website ('' when unknown).
  final String id;
  final List<int> coverColors;
}

class FaqItem {
  const FaqItem({required this.question, required this.answer});

  final String question;
  final String answer;
}
