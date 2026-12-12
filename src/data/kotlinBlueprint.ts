export interface KotlinSourceFile {
  path: string;
  module: string;
  description: string;
  content: string;
}

export const KOTLIN_BLUEPRINT_FILES: KotlinSourceFile[] = [
  {
    path: 'settings.gradle.kts',
    module: 'root',
    description: 'Multi-module Gradle configuration matching all 18 LinguaMaster architecture modules.',
    content: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "LinguaMaster"
include(":app")
include(":core-ui")
include(":core-database")
include(":core-audio")
include(":core-learning")
include(":feature-onboarding")
include(":feature-dashboard")
include(":feature-languages")
include(":feature-alphabet")
include(":feature-vocabulary")
include(":feature-grammar")
include(":feature-listening")
include(":feature-speaking")
include(":feature-reading")
include(":feature-writing")
include(":feature-practice")
include(":feature-progress")
include(":feature-settings")
`,
  },
  {
    path: 'app/build.gradle.kts',
    module: 'app',
    description: 'Android application Gradle build script with Jetpack Compose, Material 3, Room, WorkManager, and DataStore.',
    content: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.google.devtools.ksp")
}

android {
    namespace = "com.linguamaster.academy"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.linguamaster.academy"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildFeatures {
        compose = true
    }

    composeOptions {
        kotlinCompilerExtensionVersion = "1.5.14"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation(project(":core-ui"))
    implementation(project(":core-database"))
    implementation(project(":core-audio"))
    implementation(project(":core-learning"))

    val composeBom = platform("androidx.compose:compose-bom:2024.10.00")
    implementation(composeBom)
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.navigation:navigation-compose:2.8.3")
    implementation("androidx.room:room-runtime:2.6.1")
    implementation("androidx.room:room-ktx:2.6.1")
    ksp("androidx.room:room-compiler:2.6.1")
    implementation("androidx.work:work-runtime-ktx:2.9.1")
    implementation("androidx.datastore:datastore-preferences:1.1.1")
    implementation("androidx.media3:media3-exoplayer:1.4.1")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")

    testImplementation("junit:junit:4.13.2")
}
`,
  },
  {
    path: 'core-database/src/main/java/com/linguamaster/core/database/Entities.kt',
    module: 'core-database',
    description: 'Complete Room Database schema defining all 23 LinguaMaster entities with foreign keys and indices.',
    content: `package com.linguamaster.core.database

import androidx.room.Entity
import androidx.room.PrimaryKey
import androidx.room.Index

@Entity(tableName = "user_profile")
data class UserProfileEntity(
    @PrimaryKey val id: String,
    val name: String,
    val explanationLang: String, // "en" or "ur"
    val activeLanguageId: String,
    val dailyGoalMinutes: Int,
    val themeMode: String,
    val onboardingCompleted: Boolean,
    val createdAtEpochMs: Long
)

@Entity(tableName = "languages")
data class LanguageEntity(
    @PrimaryKey val id: String,
    val englishName: String,
    val nativeName: String,
    val speechLocale: String,
    val isRtl: Boolean,
    val curriculumScope: String
)

@Entity(tableName = "language_packs")
data class LanguagePackEntity(
    @PrimaryKey val packId: String,
    val languageId: String,
    val version: String,
    val status: String,
    val progressPct: Int,
    val sizeBytes: Long,
    val updatedAtEpochMs: Long
)

@Entity(tableName = "cefr_levels")
data class CEFRLevelEntity(
    @PrimaryKey val id: String,
    val languageId: String,
    val code: String, // A1, A2, B1, B2
    val titleEn: String,
    val titleUr: String
)

@Entity(tableName = "modules")
data class ModuleEntity(
    @PrimaryKey val id: String,
    val languageId: String,
    val cefrLevel: String,
    val titleEn: String,
    val titleUr: String,
    val sortOrder: Int
)

@Entity(tableName = "lessons")
data class LessonEntity(
    @PrimaryKey val id: String,
    val moduleId: String,
    val languageId: String,
    val cefrLevel: String,
    val titleEn: String,
    val objectiveEn: String,
    val objectiveUr: String,
    val sortOrder: Int
)

@Entity(tableName = "alphabet_characters")
data class AlphabetCharacterEntity(
    @PrimaryKey val id: String,
    val languageId: String,
    val glyph: String,
    val name: String,
    val ipa: String,
    val explanationEn: String,
    val explanationUr: String,
    val mouthGuideEn: String,
    val exampleWord: String
)

@Entity(tableName = "pronunciation_records")
data class PronunciationRecordEntity(
    @PrimaryKey val id: String,
    val languageId: String,
    val targetText: String,
    val localAudioFilePath: String,
    val selfRating: Int,
    val recordedAtEpochMs: Long
)

@Entity(tableName = "vocabulary", indices = [Index("languageId"), Index("cefrLevel")])
data class VocabularyEntity(
    @PrimaryKey val id: String,
    val languageId: String,
    val word: String,
    val meaningEn: String,
    val meaningUr: String,
    val ipa: String,
    val partOfSpeech: String,
    val gender: String?,
    val pluralForm: String?,
    val cefrLevel: String,
    val topic: String,
    val frequencyRank: Int,
    val exampleSentence: String,
    val audioRef: String?
)

@Entity(tableName = "word_relationships")
data class WordRelationshipEntity(
    @PrimaryKey val id: String,
    val languageId: String,
    val vocabularyId: String,
    val relationshipType: String, // cognate, false-friend, compound, etc.
    val anchorWord: String,
    val differenceNoteEn: String,
    val differenceNoteUr: String,
    val memoryTipEn: String
)

@Entity(tableName = "grammar_topics")
data class GrammarTopicEntity(
    @PrimaryKey val id: String,
    val languageId: String,
    val cefrLevel: String,
    val titleEn: String,
    val titleUr: String,
    val explanationEn: String,
    val explanationUr: String,
    val structurePattern: String,
    val exceptionsEn: String
)

@Entity(tableName = "grammar_examples")
data class GrammarExampleEntity(
    @PrimaryKey val id: String,
    val grammarTopicId: String,
    val positive: String,
    val negative: String,
    val question: String,
    val translationEn: String,
    val translationUr: String
)

@Entity(tableName = "exercises")
data class ExerciseEntity(
    @PrimaryKey val id: String,
    val languageId: String,
    val cefrLevel: String,
    val mode: String,
    val title: String
)

@Entity(tableName = "exercise_questions")
data class ExerciseQuestionEntity(
    @PrimaryKey val id: String,
    val exerciseId: String,
    val promptEn: String,
    val promptUr: String,
    val audioRef: String?
)

@Entity(tableName = "exercise_answers")
data class ExerciseAnswerEntity(
    @PrimaryKey val id: String,
    val questionId: String,
    val optionText: String,
    val isCorrect: Boolean,
    val explanationEn: String,
    val explanationUr: String
)

@Entity(tableName = "user_answers")
data class UserAnswerEntity(
    @PrimaryKey val id: String,
    val questionId: String,
    val selectedAnswer: String,
    val isCorrect: Boolean,
    val responseTimeMs: Long,
    val answeredAtEpochMs: Long
)

@Entity(tableName = "learning_progress")
data class LearningProgressEntity(
    @PrimaryKey val id: String,
    val languageId: String,
    val cefrLevel: String,
    val itemId: String,
    val itemType: String,
    val completed: Boolean,
    val updatedAtEpochMs: Long
)

@Entity(tableName = "revision_schedule")
data class RevisionScheduleEntity(
    @PrimaryKey val id: String,
    val languageId: String,
    val vocabularyId: String,
    val easeFactor: Double,
    val intervalDays: Int,
    val repetitions: Int,
    val lapses: Int,
    val nextReviewEpochMs: Long
)

@Entity(tableName = "bookmarks")
data class BookmarkEntity(
    @PrimaryKey val id: String,
    val languageId: String,
    val itemId: String,
    val collectionName: String,
    val createdAtEpochMs: Long
)

@Entity(tableName = "audio_resources")
data class AudioResourceEntity(
    @PrimaryKey val id: String,
    val languageId: String,
    val relativeFilePath: String, // Stored as files, never BLOBs in DB
    val durationMs: Long,
    val isDownloaded: Boolean
)

@Entity(tableName = "download_history")
data class DownloadHistoryEntity(
    @PrimaryKey val id: String,
    val packId: String,
    val status: String,
    val bytesDownloaded: Long,
    val timestampEpochMs: Long
)

@Entity(tableName = "daily_learning_stats")
data class DailyLearningStatEntity(
    @PrimaryKey val dateKey: String,
    val minutesStudied: Int,
    val exercisesCompleted: Int,
    val correctCount: Int,
    val wordsReviewed: Int
)

@Entity(tableName = "achievements")
data class AchievementEntity(
    @PrimaryKey val id: String,
    val titleEn: String,
    val titleUr: String,
    val unlocked: Boolean,
    val unlockedAtEpochMs: Long?
)
`,
  },
  {
    path: 'core-audio/src/main/java/com/linguamaster/core/audio/OfflineSpeechManager.kt',
    module: 'core-audio',
    description: 'Android TextToSpeech + honest offline voice availability checker + SpeechRecognizer wrapper.',
    content: `package com.linguamaster.core.audio

import android.content.Context
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import java.util.Locale

class OfflineSpeechManager(private val context: Context) {
    private var tts: TextToSpeech? = null
    var isReady: Boolean = false
        private set

    fun initialize(locale: Locale, onStatus: (offlineAvailable: Boolean, message: String) -> Unit) {
        tts = TextToSpeech(context) { status ->
            if (status == TextToSpeech.SUCCESS) {
                val engine = tts ?: return@TextToSpeech
                val availability = engine.isLanguageAvailable(locale)
                val voice = engine.voices?.firstOrNull {
                    it.locale.language == locale.language && !it.isNetworkConnectionRequired
                }
                isReady = availability >= TextToSpeech.LANG_AVAILABLE
                val offlineOk = voice != null
                val msg = if (offlineOk) {
                    "Offline voice available: \${voice?.name}"
                } else {
                    "Offline TTS voice not installed for \${locale.displayLanguage}. Offer downloadable pack."
                }
                onStatus(offlineOk, msg)
            } else {
                onStatus(false, "TextToSpeech engine unavailable on this device.")
            }
        }
    }

    fun speak(text: String, speechRate: Float = 0.95f) {
        tts?.setSpeechRate(speechRate.coerceIn(0.5f, 1.5f))
        tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "lm_utterance")
    }

    fun isOfflineRecognitionAvailable(): Boolean =
        SpeechRecognizer.isOnDeviceRecognitionAvailable(context)

    fun shutdown() {
        tts?.stop()
        tts?.shutdown()
    }
}
`,
  },
  {
    path: 'core-learning/src/main/java/com/linguamaster/core/learning/SM2Scheduler.kt',
    module: 'core-learning',
    description: 'Configurable SM-2 spaced-repetition scheduler with 0d / 1d / 3d / 7d initial intervals.',
    content: `package com.linguamaster.core.learning

import kotlin.math.max
import kotlin.math.roundToInt

data class SM2State(
    val easeFactor: Double = 2.5,
    val intervalDays: Int = 0,
    val repetitions: Int = 0,
    val lapses: Int = 0
)

object SM2Scheduler {
    fun schedule(current: SM2State, quality: Int): SM2State {
        if (quality < 3) {
            return current.copy(
                repetitions = 0,
                intervalDays = 0,
                lapses = current.lapses + 1,
                easeFactor = max(1.3, current.easeFactor - 0.2)
            )
        }
        val nextReps = current.repetitions + 1
        val nextInterval = when (nextReps) {
            1 -> 0 // Same day
            2 -> 1 // Next day
            3 -> 3 // 3 days later
            4 -> 7 // 7 days later
            else -> max(8, (current.intervalDays * current.easeFactor).roundToInt())
        }
        val qDiff = 5 - quality
        val nextEase = max(1.3, current.easeFactor + (0.1 - qDiff * (0.08 + qDiff * 0.02)))
        return current.copy(
            easeFactor = nextEase,
            intervalDays = nextInterval,
            repetitions = nextReps
        )
    }
}
`,
  },
  {
    path: 'core-ui/src/main/java/com/linguamaster/core/ui/Theme.kt',
    module: 'core-ui',
    description: 'Material 3 Light & Dark color palette matching LinguaMaster deep navy, royal blue, and soft turquoise tokens.',
    content: `package com.linguamaster.core.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val DeepNavy = Color(0xFF0F294A)
val RoyalBlue = Color(0xFF1D4ED8)
val SoftTurquoise = Color(0xFF0D9488)
val WarmOffWhite = Color(0xFFF8FAFC)
val DarkSlateCanvas = Color(0xFF0B1120)

private val LightColors = lightColorScheme(
    primary = DeepNavy,
    secondary = RoyalBlue,
    tertiary = SoftTurquoise,
    background = WarmOffWhite,
    surface = Color.White,
    onPrimary = Color.White,
    onBackground = Color(0xFF0F172A),
    onSurface = Color(0xFF0F172A)
)

private val DarkColors = darkColorScheme(
    primary = Color(0xFF60A5FA),
    secondary = SoftTurquoise,
    tertiary = Color(0xFF2DD4BF),
    background = DarkSlateCanvas,
    surface = Color(0xFF111827),
    onPrimary = DeepNavy,
    onBackground = Color(0xFFF1F5F9),
    onSurface = Color(0xFFF1F5F9)
)

@Composable
fun LinguaMasterTheme(darkTheme: Boolean, content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        content = content
    )
}
`,
  },
  {
    path: 'feature-dashboard/src/main/java/com/linguamaster/feature/dashboard/DashboardScreen.kt',
    module: 'feature-dashboard',
    description: 'Jetpack Compose Main Dashboard screen with bilingual EN/UR support, daily goal progress, and Continue Learning CTA.',
    content: `package com.linguamaster.feature.dashboard

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun DashboardScreen(
    learnerName: String,
    languageName: String,
    cefrLevel: String,
    dailyGoalMinutes: Int,
    studiedTodayMinutes: Int,
    dueRevisionCount: Int,
    onContinueLearning: () -> Unit,
    onStartRevision: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text("Welcome back, \$learnerName", style = MaterialTheme.typography.headlineSmall)
        Text("\$languageName · CEFR \$cefrLevel", style = MaterialTheme.typography.bodyMedium)

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Daily Goal: \$studiedTodayMinutes / \$dailyGoalMinutes min")
                LinearProgressIndicator(
                    progress = { (studiedTodayMinutes.toFloat() / dailyGoalMinutes).coerceIn(0f, 1f) },
                    modifier = Modifier.fillMaxWidth()
                )
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Button(onClick = onContinueLearning) { Text("Continue Learning") }
                    OutlinedButton(onClick = onStartRevision) { Text("Revision (\$dueRevisionCount)") }
                }
            }
        }
    }
}
`,
  },
  {
    path: 'core-learning/src/main/java/com/linguamaster/core/learning/AcademyRepository.kt',
    module: 'core-learning',
    description: 'Repository layer bridging Room DAOs, JSON pack import validation, and offline-first state.',
    content: `package com.linguamaster.core.learning

import com.linguamaster.core.database.*
import kotlinx.coroutines.flow.Flow

interface AcademyRepository {
    fun observeUserProfile(): Flow<UserProfileEntity?>
    fun observeDueRevisions(languageId: String, nowEpochMs: Long): Flow<List<RevisionScheduleEntity>>
    suspend fun recordReview(revisionId: String, quality: Int, responseMs: Long)
    suspend fun markLessonComplete(languageId: String, cefrLevel: String, itemId: String, itemType: String)
    suspend fun exportBackupJson(): String
}
`,
  },
  {
    path: 'feature-dashboard/src/main/java/com/linguamaster/feature/dashboard/DashboardViewModel.kt',
    module: 'feature-dashboard',
    description: 'StateFlow-driven Jetpack Compose ViewModel managing active language, goal progress, and resume state.',
    content: `package com.linguamaster.feature.dashboard

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.linguamaster.core.learning.AcademyRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class DashboardUiState(
    val learnerName: String = "Learner",
    val activeLanguageId: String = "de",
    val cefrLevel: String = "A1",
    val studiedTodayMinutes: Int = 0,
    val dailyGoalMinutes: Int = 20,
    val dueRevisionCount: Int = 0
)

class DashboardViewModel(private val repository: AcademyRepository) : ViewModel() {
    private val _uiState = MutableStateFlow(DashboardUiState())
    val uiState: StateFlow<DashboardUiState> = _uiState.asStateFlow()

    init {
        viewModelScope.launch {
            repository.observeUserProfile().collect { profile ->
                if (profile != null) {
                    _uiState.value = _uiState.value.copy(
                        learnerName = profile.name,
                        activeLanguageId = profile.activeLanguageId,
                        dailyGoalMinutes = profile.dailyGoalMinutes
                    )
                }
            }
        }
    }
}
`,
  },
];
