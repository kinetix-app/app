package cat.udl.kinetix.workoutnotification

import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

internal class WorkoutNotificationPayloadRecord : Record {
  @Field
  var mode: String = "empty"

  @Field
  var channelName: String = "Active workout"

  @Field
  var channelDescription: String = ""

  @Field
  var sessionName: String = ""

  @Field
  var startedAtMs: Double = 0.0

  @Field
  var endedAtMs: Double? = null

  @Field
  var exerciseName: String? = null

  @Field
  var exerciseImageUrl: String? = null

  @Field
  var setProgressText: String? = null

  @Field
  var previousValuesText: String? = null

  @Field
  var statusText: String? = null

  @Field
  var slotId: String? = null

  @Field
  var setId: String? = null

  @Field
  var canSaveSet: Boolean = false

  @Field
  var saveButtonLabel: String? = null

  @Field
  var saving: Boolean = false

  fun toSnapshot(): WorkoutNotificationSnapshot = WorkoutNotificationSnapshot(
    mode = mode,
    channelName = channelName,
    channelDescription = channelDescription,
    sessionName = sessionName,
    startedAtMs = startedAtMs.toLong(),
    endedAtMs = endedAtMs?.toLong(),
    exerciseName = exerciseName,
    exerciseImageUrl = exerciseImageUrl,
    setProgressText = setProgressText,
    previousValuesText = previousValuesText,
    statusText = statusText,
    slotId = slotId,
    setId = setId,
    canSaveSet = canSaveSet,
    saveButtonLabel = saveButtonLabel,
    saving = saving,
  )
}

internal data class WorkoutNotificationSnapshot(
  val mode: String,
  val channelName: String,
  val channelDescription: String,
  val sessionName: String,
  val startedAtMs: Long,
  val endedAtMs: Long?,
  val exerciseName: String?,
  val exerciseImageUrl: String?,
  val setProgressText: String?,
  val previousValuesText: String?,
  val statusText: String?,
  val slotId: String?,
  val setId: String?,
  val canSaveSet: Boolean,
  val saveButtonLabel: String?,
  val saving: Boolean,
)
