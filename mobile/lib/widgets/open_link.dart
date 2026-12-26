import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../theme/bg_text.dart';

void showNote(BuildContext context, String text) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        content: Text(text, style: bgText(fontWeight: FontWeight.w600)),
      ),
    );
}

/// Opens [url] outside the app, or over it with [inApp]; says so when the phone cannot.
Future<void> openLink(
  BuildContext context,
  String url, {
  bool inApp = false,
  String? failed,
}) async {
  var ok = false;
  try {
    ok = await launchUrl(
      Uri.parse(url),
      mode: inApp ? LaunchMode.inAppBrowserView : LaunchMode.externalApplication,
    );
  } catch (_) {
    ok = false;
  }
  if (!ok && context.mounted) {
    showNote(context, failed ?? 'Could not open the page. Try again.');
  }
}
