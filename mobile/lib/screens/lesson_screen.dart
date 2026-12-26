import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import '../state/catalog_state.dart';
import '../theme/bg_text.dart';
import '../theme/colors.dart';
import '../widgets/open_course.dart';
import '../widgets/open_link.dart';
import 'course_detail_screen.dart';

/// The classroom (or its [certificate]) inside the app: the website's page without the website's
/// menu, already logged in as this learner. Needs a [ticket] from /api/auth/app-ticket.
class LessonScreen extends StatefulWidget {
  const LessonScreen({super.key, required this.courseId, required this.ticket, this.certificate = false});

  final String courseId;
  final String ticket;
  final bool certificate;

  @override
  State<LessonScreen> createState() => _LessonScreenState();
}

class _LessonScreenState extends State<LessonScreen> {
  static const _files = MethodChannel('bizgarh/files');

  late final WebViewController _web;
  late final Uri _site = Uri.parse(CatalogScope.read(context).origin);
  bool _loading = true;
  bool _failed = false;
  bool _leaving = false;
  Route<void>? _full;

  @override
  void initState() {
    super.initState();
    _web = WebViewController(
      // Protected videos ask for this one; camera, microphone and the rest are never given.
      onPermissionRequest: (request) => request.types.every((t) => t == AndroidWebViewPermissionResourceType.protectedMediaId)
          ? request.grant()
          : request.deny(),
    )
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(BgColors.canvas)
      ..enableZoom(false)
      ..addJavaScriptChannel('BizgarhApp', onMessageReceived: (m) => _saveFile(m.message))
      ..setNavigationDelegate(NavigationDelegate(
        onNavigationRequest: _go,
        onPageFinished: (_) {
          if (mounted) setState(() => _loading = false);
        },
        onWebResourceError: (e) {
          if (mounted && !_leaving && (e.isForMainFrame ?? false)) setState(() => _failed = true);
        },
      ));
    final platform = _web.platform;
    if (platform is AndroidWebViewController) {
      platform
        ..setMediaPlaybackRequiresUserGesture(false)
        ..setCustomWidgetCallbacks(onShowCustomWidget: _enterFullScreen, onHideCustomWidget: _leaveFullScreen);
    }
    _open(widget.ticket);
  }

  void _open(String ticket) {
    final page = Uri(queryParameters: {'t': ticket, widget.certificate ? 'certificate' : 'course': widget.courseId}).query;
    _web.loadRequest(Uri.parse('$_site/app-lesson#$page'));
  }

  Future<void> _retry() async {
    final ticket = await courseTicket(context);
    if (ticket == null || !mounted) return;
    setState(() {
      _failed = false;
      _loading = true;
    });
    _open(ticket);
  }

  @override
  void dispose() {
    _leaving = true;
    // Otherwise the sound goes on until Android throws the page away.
    _web.loadRequest(Uri.parse('about:blank'));
    super.dispose();
  }

  /// This course and its certificate stay here; everything else belongs to the app or outside it.
  NavigationDecision _go(NavigationRequest request) {
    final uri = Uri.tryParse(request.url);
    if (!mounted || !request.isMainFrame || uri == null || uri.scheme == 'about') return NavigationDecision.navigate;
    if (uri.scheme == 'intent') {
      // The page's own "Open in Chrome", shown only when this phone cannot play protected video here.
      openCourseInBrowser(context, widget.courseId);
      return NavigationDecision.prevent;
    }
    if (uri.host != _site.host) {
      openLink(context, request.url);
      return NavigationDecision.prevent;
    }
    final id = uri.queryParameters['id'];
    if (uri.path == '/app-lesson' || uri.path == '/certificate' || (uri.path == '/course' && id == widget.courseId)) {
      return NavigationDecision.navigate;
    }
    final other = uri.path == '/course' && id != null ? CatalogScope.read(context).byId(id) : null;
    if (other != null) {
      Navigator.of(context).pushReplacement(MaterialPageRoute<void>(builder: (_) => CourseDetailScreen(course: other)));
    } else if (uri.path.startsWith('/api/media/')) {
      openLink(context, request.url);
    } else {
      Navigator.of(context).maybePop();
    }
    return NavigationDecision.prevent;
  }

  /// js/app-view.js hands over what the page wants to download: { name, data } with a data: URL.
  Future<void> _saveFile(String message) async {
    String? saved;
    try {
      final file = jsonDecode(message) as Map;
      final data = UriData.parse('${file['data']}');
      saved = await _files.invokeMethod<String>('save', {
        'name': '${file['name']}',
        'mime': data.mimeType,
        'bytes': data.contentAsBytes(),
      });
    } on PlatformException {
      if (mounted) await openCourseInBrowser(context, widget.courseId, certificate: widget.certificate);
      return;
    } catch (_) {
      saved = null;
    }
    if (!mounted) return;
    if (saved == null) {
      showNote(context, 'Could not save the file. Try again.');
      return;
    }
    final uri = saved;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(
        content: Text('Saved in Downloads', style: bgText(fontWeight: FontWeight.w600)),
        action: SnackBarAction(
          label: 'Open',
          onPressed: () => _files.invokeMethod<bool>('open', {'uri': uri}).catchError((_) => false),
        ),
      ));
  }

  void _enterFullScreen(Widget video, VoidCallback closed) {
    if (!mounted) return closed();
    final route = PageRouteBuilder<void>(
      pageBuilder: (_, __, ___) => ColoredBox(color: Colors.black, child: video),
      transitionDuration: Duration.zero,
      reverseTransitionDuration: Duration.zero,
    );
    _full = route;
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    SystemChrome.setPreferredOrientations([DeviceOrientation.landscapeLeft, DeviceOrientation.landscapeRight]);
    // Over the bottom tabs too.
    Navigator.of(context, rootNavigator: true).push(route).whenComplete(() {
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
      SystemChrome.setPreferredOrientations(const []);
      if (_full == route) {
        // Closed with the phone's Back: the page has to hear about it.
        _full = null;
        closed();
      }
    });
  }

  void _leaveFullScreen() {
    final route = _full;
    _full = null;
    if (route != null && route.isActive) route.navigator?.removeRoute(route);
  }

  @override
  Widget build(BuildContext context) {
    final platform = _web.platform;
    return Scaffold(
      backgroundColor: BgColors.canvas,
      appBar: AppBar(
        title: Text(widget.certificate ? 'Certificate' : 'Classroom', style: bgText(fontWeight: FontWeight.w800)),
        backgroundColor: BgColors.canvas,
        surfaceTintColor: Colors.transparent,
      ),
      body: _failed
          ? Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text('Could not load the page. Check your internet.', style: bgText(fontWeight: FontWeight.w600)),
                  const SizedBox(height: 12),
                  FilledButton(onPressed: _retry, child: Text('Try again', style: bgText(fontWeight: FontWeight.w800, color: Colors.white))),
                ],
              ),
            )
          : Stack(
              children: [
                if (platform is AndroidWebViewController)
                  WebViewWidget.fromPlatformCreationParams(
                    // Protected video can stay black when the page is drawn as a texture.
                    params: AndroidWebViewWidgetCreationParams(controller: platform, displayWithHybridComposition: true),
                  )
                else
                  WebViewWidget(controller: _web),
                if (_loading)
                  const ColoredBox(color: BgColors.canvas, child: Center(child: CircularProgressIndicator())),
              ],
            ),
    );
  }
}
