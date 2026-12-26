import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../screens/lesson_screen.dart';
import '../state/auth_state.dart';
import '../state/catalog_state.dart';
import 'open_link.dart';

bool _opening = false;

/// Opens the classroom (or its [certificate]) inside the app, already logged in as this learner.
Future<void> openCourse(BuildContext context, String courseId, {bool certificate = false}) async {
  if (_opening) return;
  _opening = true;
  String? ticket;
  try {
    ticket = await courseTicket(context);
  } finally {
    _opening = false;
  }
  if (ticket == null || !context.mounted) return;
  final catalog = CatalogScope.read(context);
  final api = AuthScope.read(context).api;
  await Navigator.of(context).push(MaterialPageRoute<void>(
    builder: (_) => LessonScreen(courseId: courseId, ticket: ticket!, certificate: certificate),
  ));
  // Lessons finished there show in the app right away.
  await catalog.loadMine(api);
}

/// Only for a phone that cannot play protected video, or save a file, inside the app.
Future<void> openCourseInBrowser(BuildContext context, String courseId, {bool certificate = false}) async {
  final origin = CatalogScope.read(context).origin;
  final ticket = await courseTicket(context);
  if (ticket == null || !context.mounted) return;
  final page = Uri(queryParameters: {'t': ticket, certificate ? 'certificate' : 'course': courseId}).query;
  var over = false;
  try {
    over = await supportsLaunchMode(LaunchMode.inAppBrowserView);
  } catch (_) {
    over = false;
  }
  if (!context.mounted) return;
  await openLink(context, '$origin/app-lesson#$page', inApp: over, failed: 'Could not open the course. Try again.');
}

/// A two-minute ticket that logs the page in as this learner; says so when there is none.
Future<String?> courseTicket(BuildContext context) async {
  final res = await AuthScope.read(context).api.post('/api/auth/app-ticket', {'action': 'start'});
  final ticket = '${res?.body['ticket'] ?? ''}';
  if (res != null && res.ok && ticket.isNotEmpty) return ticket;
  if (context.mounted) {
    showNote(
      context,
      res == null
          ? 'No internet connection. Try again.'
          : res.status == 401
              ? AuthState.expiredText
              : res.error('Could not open the course. Try again.'),
    );
  }
  return null;
}
