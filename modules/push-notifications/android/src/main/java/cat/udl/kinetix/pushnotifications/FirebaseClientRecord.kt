package cat.udl.kinetix.pushnotifications

import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

internal class FirebaseClientRecord : Record {
  @Field
  var projectId: String = ""

  @Field
  var appId: String = ""

  @Field
  var apiKey: String = ""

  @Field
  var messagingSenderId: String = ""
}
