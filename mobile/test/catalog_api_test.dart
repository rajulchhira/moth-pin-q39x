import 'dart:convert';
import 'dart:io';

import 'package:bizgarh_mobile/data/catalog_api.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  // No widget tests in this file: they switch real requests off.
  test('Learner counts are really asked for over the network', () async {
    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    String? asked;
    server.listen((req) async {
      asked = '${req.method} ${req.uri.path} ${await utf8.decodeStream(req)}';
      req.response.write('{"ok":true,"counts":{"slingshot":12}}');
      await req.response.close();
    });
    final doc = await CatalogApi(origin: 'http://127.0.0.1:${server.port}').fetchLearnerCounts();
    await server.close(force: true);
    expect(asked, 'POST /api/catalog/commerce {"action":"learner_counts"}');
    expect(doc['counts'], {'slingshot': 12});
  });
}
