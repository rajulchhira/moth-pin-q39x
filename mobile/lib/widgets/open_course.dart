import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../state/auth_state.dart';
import '../state/catalog_state.dart';
import 'open_link.dart';

bool _opening = false;

/// Opens the classroom (or its [certificate]) over the app, already logged in as this learner.
/// It is a browser screen, not a WebView: the protected videos are only reliable in a real browser.
Future<void> openCourse(BuildContext context, String courseId, {bool certificate = false}) async {
  if (_opening) return;
  _opening = true;
  try {
    final origin = CatalogScope.read(context).origin;
    final res = await AuthScope.read(context).api.post('/api/auth/app-ticket', {'action': 'start'});
    if (!context.mounted) return;
    final ticket = '${res?.body['ticket'] ?? ''}';
    if (res == null || !res.ok || ticket.isEmpty) {
      showNote(
        context,
        res == null
            ? 'No internet connection. Try again.'
            : res.status == 401
                ? AuthState.expiredText
                : res.error('Could not open the course. Try again.'),
      );
      return;
    }
    final page = Uri(queryParameters: {'t': ticket, certificate ? 'certificate' : 'course': courseId}).query;
    var over = false;
    try {
      over = await supportsLaunchMode(LaunchMode.inAppBrowserView);
    } catch (_) {
      over = false;
    }
    if (!context.mounted) return;
    await openLink(context, '$origin/app-lesson#$page', inApp: over, failed: 'Could not open the course. Try again.');
  } finally {
    _opening = false;
  }
}
