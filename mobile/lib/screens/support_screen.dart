import 'package:flutter/material.dart';

import '../data/sample_data.dart';
import '../state/auth_state.dart';
import '../state/catalog_state.dart';
import '../state/profile_state.dart';
import '../theme/bg_text.dart';
import '../theme/colors.dart';
import '../widgets/open_link.dart';

/// Sends a ticket to the same Help desk as www.bizgarh.com/contact. With [deleteAccount] it is
/// the request to delete the account, handled the way www.bizgarh.com/data-deletion describes.
class SupportScreen extends StatefulWidget {
  const SupportScreen({super.key, this.deleteAccount = false});

  final bool deleteAccount;

  @override
  State<SupportScreen> createState() => _SupportScreenState();
}

class _SupportScreenState extends State<SupportScreen> {
  final _whatsapp = TextEditingController();
  final _message = TextEditingController();
  bool _seeded = false;
  bool _busy = false;
  bool _sent = false;
  String? _error;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_seeded) return;
    _seeded = true;
    _whatsapp.text = ProfileScope.read(context).phone;
  }

  @override
  void dispose() {
    _whatsapp.dispose();
    _message.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final auth = AuthScope.read(context);
    final typed = _whatsapp.text.trim();
    final digits = typed.replaceAll(RegExp(r'\D'), '');
    final note = _message.text.trim();
    if (digits.length < 10) {
      setState(() => _error = 'Enter your WhatsApp number (10 digits)');
      return;
    }
    if (!widget.deleteAccount && note.isEmpty) {
      setState(() => _error = 'Write what you need help with');
      return;
    }
    if (widget.deleteAccount && !await _confirmDelete()) return;
    if (!mounted) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    final res = await auth.api.post(
      '/api/support',
      {
        'name': auth.name.isEmpty ? 'Learner' : auth.name,
        'email': auth.email,
        'whatsapp': digits.length == 10 ? '+91$digits' : typed,
        'message': widget.deleteAccount
            ? 'Data deletion request: full account deletion for ${auth.email} (sent from the Android app).'
                '${note.isEmpty ? '' : '\n\n$note'}'
            : note,
        'source': 'contact',
      },
      // The site also emails the desk before it answers.
      timeout: const Duration(seconds: 45),
    );
    if (!mounted) return;
    setState(() {
      _busy = false;
      _sent = res != null && res.ok;
      if (!_sent) {
        _error = res == null
            ? 'No internet connection. Check your network and try again.'
            : res.error('Could not send it. Try again.');
      }
    });
  }

  Future<bool> _confirmDelete() async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('Delete your account?', style: bgText(fontWeight: FontWeight.w800, fontSize: 18)),
        content: Text(
          'You will lose access to your courses, progress and certificates. After the account is deleted this cannot be undone.',
          style: bgText(fontWeight: FontWeight.w600, fontSize: 14, height: 1.4),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: Text('Cancel', style: bgText(fontWeight: FontWeight.w800)),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: Text(
              'Send request',
              style: bgText(fontWeight: FontWeight.w800, color: BgColors.magenta),
            ),
          ),
        ],
      ),
    );
    return yes == true;
  }

  @override
  Widget build(BuildContext context) {
    final delete = widget.deleteAccount;
    final muted = bgText(
      fontWeight: FontWeight.w600,
      fontSize: 14,
      height: 1.45,
      color: BgColors.muted,
    );
    return Scaffold(
      backgroundColor: BgColors.canvas,
      appBar: AppBar(
        title: Text(
          delete ? 'Delete account' : 'Raise a ticket',
          style: bgText(fontWeight: FontWeight.w800),
        ),
        backgroundColor: BgColors.canvas,
        surfaceTintColor: Colors.transparent,
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
        children: _sent
            ? [
                const SizedBox(height: 32),
                const Icon(Icons.check_circle_rounded, size: 52, color: Color(0xFF16A34A)),
                const SizedBox(height: 14),
                Text(
                  delete ? 'Request sent' : 'Ticket sent',
                  textAlign: TextAlign.center,
                  style: bgText(fontWeight: FontWeight.w800, fontSize: 20),
                ),
                const SizedBox(height: 8),
                Text(
                  delete
                      ? 'We will confirm by email and delete the account within 30 days.'
                      : 'Our team will reply on ${AuthScope.of(context).email} or WhatsApp.',
                  textAlign: TextAlign.center,
                  style: muted,
                ),
                const SizedBox(height: 18),
                _button('Done', () => Navigator.of(context).pop()),
              ]
            : [
                Text(
                  delete
                      ? 'This asks us to close ${AuthScope.of(context).email} and delete your name, mobile number, photo and profile details. Payment records may be kept where the law requires it.'
                      : 'Tell us what is not working. Do not send passwords or codes.',
                  style: muted,
                ),
                if (delete)
                  Align(
                    alignment: Alignment.centerLeft,
                    child: TextButton(
                      style: TextButton.styleFrom(padding: EdgeInsets.zero),
                      onPressed: () => openLink(
                        context,
                        '${CatalogScope.read(context).origin}/data-deletion',
                        inApp: true,
                      ),
                      child: Text(
                        'What we delete and keep',
                        style: bgText(fontWeight: FontWeight.w800, color: BgColors.indigo),
                      ),
                    ),
                  ),
                const SizedBox(height: 16),
                if (_error != null) ...[
                  Text(
                    _error!,
                    style: bgText(
                      fontWeight: FontWeight.w700,
                      fontSize: 13,
                      color: const Color(0xFFB91C1C),
                    ),
                  ),
                  const SizedBox(height: 12),
                ],
                TextField(
                  controller: _whatsapp,
                  keyboardType: TextInputType.phone,
                  decoration: const InputDecoration(labelText: 'WhatsApp number'),
                  style: bgText(fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 14),
                TextField(
                  controller: _message,
                  minLines: delete ? 2 : 5,
                  maxLines: 10,
                  maxLength: 2000,
                  decoration: InputDecoration(
                    labelText: delete ? 'Reason (optional)' : 'Your message',
                    alignLabelWithHint: true,
                  ),
                  style: bgText(fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 10),
                _button(
                  delete ? 'Request account deletion' : 'Send ticket',
                  _busy ? null : _send,
                  color: delete ? BgColors.magenta : BgColors.indigo,
                ),
                const SizedBox(height: 10),
                TextButton(
                  onPressed: () => openLink(
                    context,
                    supportMail(delete ? 'Data deletion request' : ''),
                    failed: 'No email app found. Write to ${SampleData.supportEmail}',
                  ),
                  child: Text(
                    'Or email ${SampleData.supportEmail}',
                    style: bgText(fontWeight: FontWeight.w700, color: BgColors.indigo),
                  ),
                ),
              ],
      ),
    );
  }

  Widget _button(String label, VoidCallback? onPressed, {Color color = BgColors.indigo}) {
    return FilledButton(
      onPressed: onPressed,
      style: FilledButton.styleFrom(
        backgroundColor: color,
        foregroundColor: Colors.white,
        minimumSize: const Size.fromHeight(48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
      child: _busy
          ? const SizedBox(
              width: 22,
              height: 22,
              child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
            )
          : Text(label, style: bgText(fontWeight: FontWeight.w800, color: Colors.white)),
    );
  }
}

String supportMail([String subject = '']) =>
    'mailto:${SampleData.supportEmail}${subject.isEmpty ? '' : '?subject=${Uri.encodeComponent(subject)}'}';
