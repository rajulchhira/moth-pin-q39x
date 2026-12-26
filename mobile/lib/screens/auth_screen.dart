import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../state/auth_state.dart';
import '../theme/bg_text.dart';
import '../theme/colors.dart';

/// Opens the public-site-style Login / Create account flow.
Future<bool> openAuthScreen(BuildContext context) async {
  final ok = await Navigator.of(context).push<bool>(
    MaterialPageRoute<bool>(builder: (_) => const AuthScreen()),
  );
  return ok == true;
}

enum _AuthPane { login, signup, forgot, otp, reset }

/// Mirrors www loginModal / signupModal / forgotModal / otpModal.
class AuthScreen extends StatefulWidget {
  const AuthScreen({super.key});

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  _AuthPane _pane = _AuthPane.login;
  final _loginEmail = TextEditingController();
  final _loginPass = TextEditingController();
  final _signName = TextEditingController();
  final _signEmail = TextEditingController();
  final _signPass = TextEditingController();
  final _forgotEmail = TextEditingController();
  final _resetPass = TextEditingController();
  final _otp = TextEditingController();
  bool _busy = false;
  bool _obscureLogin = true;
  bool _obscureSign = true;
  bool _obscureReset = true;
  String? _error;

  @override
  void dispose() {
    _loginEmail.dispose();
    _loginPass.dispose();
    _signName.dispose();
    _signEmail.dispose();
    _signPass.dispose();
    _forgotEmail.dispose();
    _resetPass.dispose();
    _otp.dispose();
    super.dispose();
  }

  void _finish(AuthState auth) {
    // As the first screen there is nothing to go back to: LoginGate shows the app instead.
    final navigator = Navigator.of(context);
    if (navigator.canPop()) navigator.pop(true);
  }

  /// One step back inside this screen: code → where it was asked for → login.
  void _stepBack(AuthState auth) {
    final from = _pane;
    final signingUp = auth.pendingOtp?.purpose == 'signup';
    if (from == _AuthPane.otp || from == _AuthPane.reset) auth.clearOtp();
    setState(() {
      _error = null;
      _pane = from != _AuthPane.otp
          ? _AuthPane.login
          : signingUp
              ? _AuthPane.signup
              : _AuthPane.forgot;
    });
  }

  Future<void> _run(Future<String?> Function() action) async {
    AuthScope.read(context).clearNotice();
    setState(() {
      _busy = true;
      _error = null;
    });
    final err = await action();
    if (!mounted) return;
    setState(() {
      _busy = false;
      _error = err;
    });
  }

  String get _otpTyped => _otp.text;

  Future<void> _google(AuthState auth) async {
    auth.clearNotice();
    setState(() {
      _busy = true;
      _error = null;
    });
    final err = await auth.signInWithGoogle();
    if (!mounted) return;
    if (err == null) {
      _finish(auth);
      return;
    }
    setState(() {
      _busy = false;
      _error = err == AuthState.cancelled ? null : err;
    });
  }

  @override
  Widget build(BuildContext context) {
    final auth = AuthScope.of(context);
    final pending = auth.pendingOtp;
    final message = _error ?? auth.notice;

    String title;
    String subtitle;
    switch (_pane) {
      case _AuthPane.login:
        title = 'Welcome back';
        subtitle = 'Login to continue your lessons.';
      case _AuthPane.signup:
        title = 'Join Bizgarh';
        subtitle = 'Create an account to enroll and track progress.';
      case _AuthPane.forgot:
        title = 'Forgot password';
        subtitle = 'We will email you a 6-digit code to reset it.';
      case _AuthPane.otp:
        title = 'Check your email';
        subtitle =
            'Enter the 6-digit code we sent to ${pending?.email ?? 'your email'}. Check Spam if it is not in the inbox.';
      case _AuthPane.reset:
        title = 'Set a new password';
        subtitle = 'Choose a password for ${pending?.email ?? 'your account'}';
    }

    return PopScope(
      canPop: _pane == _AuthPane.login,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && !_busy) _stepBack(auth);
      },
      child: Scaffold(
      backgroundColor: BgColors.canvas,
      appBar: AppBar(
        backgroundColor: BgColors.canvas,
        surfaceTintColor: Colors.transparent,
        title: Text('Bizgarh', style: bgText(fontWeight: FontWeight.w800)),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
        children: [
          Text(
            title,
            style: bgText(
              fontWeight: FontWeight.w800,
              fontSize: 26,
              letterSpacing: -0.4,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            subtitle,
            style: bgText(
              fontWeight: FontWeight.w600,
              fontSize: 14,
              color: BgColors.muted,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 22),
          if (message != null) ...[
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFFEE2E2),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Text(
                message,
                style: bgText(
                  fontWeight: FontWeight.w700,
                  fontSize: 13,
                  color: const Color(0xFFB91C1C),
                ),
              ),
            ),
            const SizedBox(height: 14),
          ],
          if (_pane == _AuthPane.login) ..._loginFields(auth),
          if (_pane == _AuthPane.signup) ..._signupFields(auth),
          if (_pane == _AuthPane.forgot) ..._forgotFields(auth),
          if (_pane == _AuthPane.otp) ..._otpFields(auth, pending),
          if (_pane == _AuthPane.reset) ..._resetFields(auth),
        ],
      ),
      ),
    );
  }

  List<Widget> _loginFields(AuthState auth) {
    return [
      _googleButton(auth),
      _orDivider(),
      _field(
        label: 'Email',
        controller: _loginEmail,
        keyboardType: TextInputType.emailAddress,
        autofill: const [AutofillHints.email],
      ),
      const SizedBox(height: 12),
      _field(
        label: 'Password',
        controller: _loginPass,
        obscure: _obscureLogin,
        autofill: const [AutofillHints.password],
        suffix: IconButton(
          onPressed: () => setState(() => _obscureLogin = !_obscureLogin),
          icon: Icon(
            _obscureLogin ? Icons.visibility_outlined : Icons.visibility_off_outlined,
          ),
        ),
      ),
      Align(
        alignment: Alignment.centerRight,
        child: TextButton(
          onPressed: _busy
              ? null
              : () => setState(() {
                    _pane = _AuthPane.forgot;
                    _error = null;
                    _forgotEmail.text = _loginEmail.text;
                  }),
          child: Text(
            'Forgot password?',
            style: bgText(fontWeight: FontWeight.w700, color: BgColors.indigo),
          ),
        ),
      ),
      const SizedBox(height: 8),
      _primary(
        label: 'Login',
        onPressed: _busy
            ? null
            : () => _run(() async {
                  final err = await auth.login(
                    email: _loginEmail.text,
                    password: _loginPass.text,
                  );
                  if (err != null) return err;
                  if (!mounted) return null;
                  _finish(auth);
                  return null;
                }),
      ),
      const SizedBox(height: 16),
      _switchRow(
        'New here?',
        'Create account',
        () => setState(() {
          _pane = _AuthPane.signup;
          _error = null;
        }),
      ),
    ];
  }

  List<Widget> _signupFields(AuthState auth) {
    return [
      _googleButton(auth),
      _orDivider(),
      _field(label: 'Name', controller: _signName, autofill: const [AutofillHints.name]),
      const SizedBox(height: 12),
      _field(
        label: 'Email',
        controller: _signEmail,
        keyboardType: TextInputType.emailAddress,
        autofill: const [AutofillHints.email],
      ),
      const SizedBox(height: 12),
      _field(
        label: 'Password',
        controller: _signPass,
        obscure: _obscureSign,
        autofill: const [AutofillHints.newPassword],
        suffix: IconButton(
          onPressed: () => setState(() => _obscureSign = !_obscureSign),
          icon: Icon(
            _obscureSign ? Icons.visibility_outlined : Icons.visibility_off_outlined,
          ),
        ),
      ),
      const SizedBox(height: 18),
      _primary(
        label: 'Send code to my email',
        onPressed: _busy
            ? null
            : () => _run(() async {
                  final err = await auth.beginSignup(
                    name: _signName.text,
                    email: _signEmail.text,
                    password: _signPass.text,
                  );
                  if (err != null) return err;
                  if (!mounted) return null;
                  _otp.clear();
                  setState(() => _pane = _AuthPane.otp);
                  return null;
                }),
      ),
      const SizedBox(height: 16),
      _switchRow(
        'Already have an account?',
        'Login',
        () => setState(() {
          _pane = _AuthPane.login;
          _error = null;
        }),
      ),
    ];
  }

  List<Widget> _forgotFields(AuthState auth) {
    return [
      _field(
        label: 'Email',
        controller: _forgotEmail,
        keyboardType: TextInputType.emailAddress,
      ),
      const SizedBox(height: 18),
      _primary(
        label: 'Send code',
        onPressed: _busy
            ? null
            : () => _run(() async {
                  final err = await auth.beginPasswordReset(_forgotEmail.text);
                  if (err != null) return err;
                  if (!mounted) return null;
                  _otp.clear();
                  setState(() => _pane = _AuthPane.otp);
                  return null;
                }),
      ),
      const SizedBox(height: 16),
      _switchRow(
        '',
        'Back to login',
        () => setState(() {
          _pane = _AuthPane.login;
          _error = null;
        }),
      ),
    ];
  }

  List<Widget> _otpFields(AuthState auth, PendingOtp? pending) {
    return [
      TextField(
        controller: _otp,
        autofocus: true,
        textAlign: TextAlign.center,
        keyboardType: TextInputType.number,
        maxLength: 6,
        autofillHints: const [AutofillHints.oneTimeCode],
        inputFormatters: [FilteringTextInputFormatter.digitsOnly],
        decoration: InputDecoration(
          counterText: '',
          hintText: '------',
          filled: true,
          fillColor: BgColors.white,
          border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(14),
            borderSide: BorderSide(color: BgColors.line),
          ),
          enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(14),
            borderSide: BorderSide(color: BgColors.line),
          ),
        ),
        style: bgText(fontWeight: FontWeight.w800, fontSize: 26, letterSpacing: 10),
      ),
      const SizedBox(height: 18),
      _primary(
        label: 'Verify & continue',
        onPressed: _busy
            ? null
            : () => _run(() async {
                  final err = await auth.verifyOtp(_otpTyped);
                  if (err != null) return err;
                  if (!mounted) return null;
                  if (auth.pendingOtp?.purpose == 'reset') {
                    setState(() => _pane = _AuthPane.reset);
                    return null;
                  }
                  _finish(auth);
                  return null;
                }),
      ),
      const SizedBox(height: 8),
      TextButton(
        onPressed: _busy
            ? null
            : () => _run(() async {
                  final err = await auth.resendOtp();
                  if (err != null) return err;
                  _otp.clear();
                  if (!mounted) return null;
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      content: Text(
                        'New code sent to ${pending?.email ?? 'your email'}',
                        style: bgText(fontWeight: FontWeight.w600),
                      ),
                    ),
                  );
                  return null;
                }),
        child: Text(
          'Send a new code',
          style: bgText(fontWeight: FontWeight.w700, color: BgColors.indigo),
        ),
      ),
      TextButton(
        onPressed: _busy ? null : () => _stepBack(auth),
        child: Text(
          'Change email',
          style: bgText(fontWeight: FontWeight.w700, color: BgColors.indigo),
        ),
      ),
    ];
  }

  List<Widget> _resetFields(AuthState auth) {
    return [
      _field(
        label: 'New password',
        controller: _resetPass,
        obscure: _obscureReset,
        suffix: IconButton(
          onPressed: () => setState(() => _obscureReset = !_obscureReset),
          icon: Icon(
            _obscureReset ? Icons.visibility_outlined : Icons.visibility_off_outlined,
          ),
        ),
      ),
      const SizedBox(height: 18),
      _primary(
        label: 'Update password',
        onPressed: _busy
            ? null
            : () => _run(() async {
                  final err = await auth.completePasswordReset(_resetPass.text);
                  if (err != null) return err;
                  if (!mounted) return null;
                  _finish(auth);
                  return null;
                }),
      ),
    ];
  }

  Widget _field({
    required String label,
    required TextEditingController controller,
    TextInputType? keyboardType,
    bool obscure = false,
    String? hint,
    List<String>? autofill,
    Widget? suffix,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: bgText(fontWeight: FontWeight.w700, fontSize: 13)),
        const SizedBox(height: 6),
        TextField(
          controller: controller,
          keyboardType: keyboardType,
          obscureText: obscure,
          autofillHints: autofill,
          decoration: InputDecoration(
            hintText: hint,
            filled: true,
            fillColor: BgColors.white,
            suffixIcon: suffix,
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(14),
              borderSide: BorderSide(color: BgColors.line),
            ),
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(14),
              borderSide: BorderSide(color: BgColors.line),
            ),
          ),
          style: bgText(fontWeight: FontWeight.w600, fontSize: 15),
        ),
      ],
    );
  }

  Widget _googleButton(AuthState auth) {
    return OutlinedButton(
      onPressed: _busy ? null : () => _google(auth),
      style: OutlinedButton.styleFrom(
        backgroundColor: BgColors.white,
        foregroundColor: BgColors.ink,
        minimumSize: const Size.fromHeight(50),
        side: BorderSide(color: BgColors.line),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            'G',
            style: bgText(fontWeight: FontWeight.w800, fontSize: 20, color: const Color(0xFF4285F4)),
          ),
          const SizedBox(width: 10),
          Flexible(
            child: Text(
              'Continue with Google',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: bgText(fontWeight: FontWeight.w800, fontSize: 15, color: BgColors.ink),
            ),
          ),
        ],
      ),
    );
  }

  Widget _orDivider() {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 16),
      child: Row(
        children: [
          Expanded(child: Divider(color: BgColors.line)),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Text(
              'or use email',
              style: bgText(fontWeight: FontWeight.w700, fontSize: 12, color: BgColors.muted),
            ),
          ),
          Expanded(child: Divider(color: BgColors.line)),
        ],
      ),
    );
  }

  Widget _primary({required String label, VoidCallback? onPressed}) {
    return FilledButton(
      onPressed: onPressed,
      style: FilledButton.styleFrom(
        backgroundColor: BgColors.indigo,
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
          : Text(
              label,
              style: bgText(fontWeight: FontWeight.w800, color: Colors.white),
            ),
    );
  }

  Widget _switchRow(String lead, String action, VoidCallback onTap) {
    return Wrap(
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        if (lead.isNotEmpty)
          Text(
            '$lead ',
            style: bgText(fontWeight: FontWeight.w600, color: BgColors.muted),
          ),
        TextButton(
          onPressed: _busy ? null : onTap,
          child: Text(
            action,
            style: bgText(fontWeight: FontWeight.w800, color: BgColors.indigo),
          ),
        ),
      ],
    );
  }
}
