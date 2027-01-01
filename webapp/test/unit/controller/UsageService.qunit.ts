import UsageService, {
	getQuizIdentity,
	type UsageRecord
} from "io/github/eborzykh/quizstudio/service/UsageService";
import QuizService, {type Quiz} from "io/github/eborzykh/quizstudio/service/QuizService";
import ODataModel from "sap/ui/model/odata/v2/ODataModel";

QUnit.module("Usage service");

function buildWelcomePageData(quizzes: Quiz[], usages: UsageRecord[], currentUser = "DEVELOPER") {
	return UsageService.buildWelcomePageData(quizzes, usages, currentUser);
}

function buildProgressForQuizzes(quizzes: Quiz[], usages: UsageRecord[], currentUser = "DEVELOPER") {
	return UsageService.buildProgressForQuizzes(quizzes, usages, currentUser);
}

function createQuiz(uploadDate: Date, questionCount: number): Quiz {
	return {
		TestId: "17",
		Description: "Quiz",
		Upload_By_Name: "Quiz Author",
		UploadBy: "DEVELOPER",
		UploadOn: uploadDate,
		UploadAt: {__edmType: "Edm.Time", ms: 3600000},
		Published: "X",
		Part_Count: 0,
		Question_Count: questionCount
	};
}

function createUsage(
	quiz: Quiz,
	syncId: string,
	questions: Array<[string, string]>,
	progressPercent: number
): UsageRecord {
	return {
		SyncId: syncId,
		SyncBy: "DEVELOPER",
		TestId: quiz.TestId,
		UploadOn: quiz.UploadOn,
		UploadAt: quiz.UploadAt,
		Percentage: progressPercent,
		to_Usage_Details: {
			results: questions.map(([questionId, progress]) => ({
				SyncId: syncId,
				Progress: progress,
				to_Usage_Questions: {
					results: [
						{
							TestId: quiz.TestId,
							QuestionId: questionId,
							Progress: progress
						}
					]
				}
			}))
		}
	};
}

function createWelcomeQuiz(
	testId: string,
	description: string,
	uploadDate: Date,
	uploadTime: number,
	published = "X"
): Quiz {
	return {
		TestId: testId,
		Description: description,
		Upload_By_Name: "Quiz Author",
		UploadBy: "DEVELOPER",
		UploadOn: uploadDate,
		UploadAt: {__edmType: "Edm.Time", ms: uploadTime},
		Published: published,
		Part_Count: 0,
		Question_Count: 10
	};
}

function createWelcomeUsage(
	quiz: Quiz,
	syncId: string,
	syncBy: string,
	lastOn: Date | string,
	correct: number,
	progressPercent: number,
	questionProgress?: string[]
): UsageRecord {
	const total = quiz.Question_Count ?? 10;
	const correctCount = Math.min(correct, total);
	const completedCount = Math.min(total, Math.max(correctCount, Math.round((progressPercent / 100) * total)));
	const progressValues =
		questionProgress ??
		Array.from({length: total}, (_, index) =>
			index < correctCount ? "5" : index < completedCount ? "2" : "0"
		);
	return {
		SyncId: syncId,
		SyncBy: syncBy,
		TestId: quiz.TestId,
		UploadOn: quiz.UploadOn,
		UploadAt: quiz.UploadAt,
		Total: total,
		Correct: correct,
		Percentage: progressPercent,
		LastOn: lastOn,
		to_Usage_Details: {
			results: progressValues.map((progress, index) => ({
				SyncId: syncId,
				Progress: progress,
				to_Usage_Questions: {
					results: [
						{
							TestId: quiz.TestId,
							QuestionId: `Q${index + 1}`,
							Progress: progress
						}
					]
				}
			}))
		}
	};
}

QUnit.test("matches progress by full quiz identity and counts progress categories", function (assert) {
	const firstQuiz = createQuiz(new Date(2026, 11, 1), 4);
	const secondQuiz = createQuiz(new Date(2026, 11, 2), 1);
	const progress = buildProgressForQuizzes(
		[firstQuiz, secondQuiz],
		[
			createUsage(firstQuiz, "A001", [
				["1", "5"],
				["2", "2"],
				["3", "1"]
			], 37),
			createUsage(secondQuiz, "A002", [["1", "5"]], 88)
		]
	);

	assert.strictEqual(progress[getQuizIdentity(firstQuiz)].correct, 1);
	assert.strictEqual(progress[getQuizIdentity(firstQuiz)].improved, 1);
	assert.strictEqual(progress[getQuizIdentity(firstQuiz)].incorrect, 1);
	assert.strictEqual(progress[getQuizIdentity(firstQuiz)].unanswered, 1);
	assert.strictEqual(progress[getQuizIdentity(firstQuiz)].completionPercent, 37);
	assert.strictEqual(progress[getQuizIdentity(firstQuiz)].questionCompletionPercent, 50);
	assert.strictEqual(progress[getQuizIdentity(secondQuiz)].correct, 1);
	assert.strictEqual(progress[getQuizIdentity(secondQuiz)].completionPercent, 88);
	assert.strictEqual(progress[getQuizIdentity(secondQuiz)].questionCompletionPercent, 100);
});

QUnit.test("treats a quiz with no Usage record as unanswered", function (assert) {
	const quiz = createQuiz(new Date(2026, 11, 1), 3);
	const progress = buildProgressForQuizzes([quiz], []);
	const quizProgress = progress[getQuizIdentity(quiz)];

	assert.strictEqual(quizProgress.unanswered, 3);
	assert.strictEqual(quizProgress.completionPercent, 0);
});

QUnit.test("uses the supplied user for personal progress and achievements", function (assert) {
	const quiz = createQuiz(new Date(2026, 11, 1), 2);
	quiz.UploadBy = "ALICE";
	const alice = createUsage(quiz, "A001", [["1", "5"]], 50);
	alice.SyncBy = "ALICE";
	const developer = createUsage(quiz, "A002", [["1", "1"]], 10);

	const progress = buildProgressForQuizzes([quiz], [alice, developer], "ALICE");
	const welcome = buildWelcomePageData([quiz], [alice, developer], "ALICE");
	assert.strictEqual(progress[getQuizIdentity(quiz)].completionPercent, 50);
	assert.strictEqual(progress[getQuizIdentity(quiz)].correct, 1);
	assert.ok(welcome.achievements.publishedQuiz);
	assert.strictEqual(welcome.continueLearning[0]?.completionPercent, 50);
});

QUnit.test("continues with an available attended quiz", function (assert) {
	const availableQuiz = createWelcomeQuiz("17", "Available quiz", new Date(2026, 11, 1), 3600000);
	const unavailableQuiz = createWelcomeQuiz("18", "Unavailable quiz", new Date(2026, 11, 2), 3600000);
	const lastAvailableAttendance = new Date(2026, 11, 7);
	const lastUnavailableAttendance = new Date(2026, 11, 8);

	const result = buildWelcomePageData(
		[availableQuiz],
		[
			createWelcomeUsage(unavailableQuiz, "U01", "DEVELOPER", lastUnavailableAttendance, 5, 50),
			createWelcomeUsage(availableQuiz, "U02", "DEVELOPER", lastAvailableAttendance, 4, 40)
		]
	);

	assert.strictEqual(result.continueLearning.length, 1);
	assert.strictEqual(result.continueLearning[0].TestId, availableQuiz.TestId);
	assert.strictEqual(result.continueLearning[0].lastAttendedOn, lastAvailableAttendance);
});

QUnit.test("keeps available in-progress quizzes even when last-attended date is missing", function (assert) {
	const availableQuiz = createWelcomeQuiz("17", "Dated quiz", new Date(2026, 11, 1), 3600000);
	const undatedQuiz = createWelcomeQuiz("18", "Undated quiz", new Date(2026, 11, 2), 3600000);
	const lastAttended = new Date(2026, 11, 7);

	const result = buildWelcomePageData(
		[availableQuiz, undatedQuiz],
		[
			createWelcomeUsage(undatedQuiz, "U01", "DEVELOPER", "", 0, 0),
			createWelcomeUsage(availableQuiz, "U02", "DEVELOPER", lastAttended, 4, 40)
		]
	);

	assert.deepEqual(
		result.continueLearning.map((quiz) => quiz.TestId),
		[availableQuiz.TestId, undatedQuiz.TestId]
	);
});

QUnit.test("includes all current-user quizzes with progress below 100 in Continue Learning", function (assert) {
	const first = createWelcomeQuiz("17", "First quiz", new Date(2026, 11, 1), 3600000);
	const second = createWelcomeQuiz("18", "Second quiz", new Date(2026, 11, 2), 3600000);
	const completed = createWelcomeQuiz("19", "Completed quiz", new Date(2026, 11, 3), 3600000);

	const result = buildWelcomePageData(
		[first, second, completed],
		[
			createWelcomeUsage(first, "U01", "DEVELOPER", new Date(2026, 11, 4), 0, 0),
			createWelcomeUsage(second, "U02", "DEVELOPER", new Date(2026, 11, 5), 5, 40),
			createWelcomeUsage(completed, "U03", "DEVELOPER", new Date(2026, 11, 6), 10, 100)
		]
	);

	assert.deepEqual(
		result.continueLearning.map((quiz) => quiz.TestId),
		[second.TestId, first.TestId]
	);
});

QUnit.test("separates fully completed but not mastered quizzes into Not Mastered", function (assert) {
	const notMastered = createWelcomeQuiz("17", "Not mastered quiz", new Date(2026, 11, 1), 3600000);
	const mastered = createWelcomeQuiz("18", "Mastered quiz", new Date(2026, 11, 2), 3600000);
	const result = buildWelcomePageData(
		[notMastered, mastered],
		[
			createWelcomeUsage(
				notMastered,
				"U01",
				"DEVELOPER",
				new Date(2026, 11, 3),
				0,
				100,
				Array.from({length: 10}, () => "2")
			),
			createWelcomeUsage(
				mastered,
				"U02",
				"DEVELOPER",
				new Date(2026, 11, 4),
				10,
				100
			)
		]
	);

	assert.deepEqual(
		result.continueLearning.map((quiz) => quiz.TestId),
		[]
	);
	assert.deepEqual(
		result.notMasteredQuizzes.map((quiz) => quiz.TestId),
		[notMastered.TestId]
	);
});

QUnit.test("limits Continue Learning to five selected quizzes", function (assert) {
	const quizzes = [
		createWelcomeQuiz("17", "Quiz 1", new Date(2026, 11, 1), 3600000),
		createWelcomeQuiz("18", "Quiz 2", new Date(2026, 11, 2), 3600000),
		createWelcomeQuiz("19", "Quiz 3", new Date(2026, 11, 3), 3600000),
		createWelcomeQuiz("20", "Quiz 4", new Date(2026, 11, 4), 3600000),
		createWelcomeQuiz("21", "Quiz 5", new Date(2026, 11, 5), 3600000),
		createWelcomeQuiz("22", "Quiz 6", new Date(2026, 11, 6), 3600000)
	];
	const usages = quizzes.map((quiz, index) =>
		createWelcomeUsage(
			quiz,
			`U${index + 1}`,
			"DEVELOPER",
			new Date(2026, 11, index + 7),
			index,
			index * 10
		)
	);

	const result = buildWelcomePageData(quizzes, usages);

	assert.strictEqual(result.continueLearning.length, 5);
	assert.deepEqual(
		result.continueLearning.map((quiz) => quiz.TestId),
		["22", "21", "20", "19", "18"]
	);
});

QUnit.test("builds welcome summaries and ranks published quiz trends using distinct users", function (assert) {
	const quizzes = [
		createWelcomeQuiz("17", "Alpha Quiz", new Date(2026, 11, 1), 3600000),
		createWelcomeQuiz("18", "Beta Quiz", new Date(2026, 11, 2), 3600000),
		createWelcomeQuiz("19", "Gamma Quiz", new Date(2026, 11, 3), 3600000),
		createWelcomeQuiz("20", "Newest Quiz", new Date(2026, 11, 4), 3600000),
		createWelcomeQuiz("21", "Private Quiz", new Date(2026, 11, 5), 3600000, "")
	];
	const [alpha, beta, gamma, newest, privateQuiz] = quizzes;
	const usages = [
		createWelcomeUsage(
			alpha,
			"U01",
			"DEVELOPER",
			`/Date(${new Date(2026, 11, 3).getTime()})/`,
			8,
			80
		),
		createWelcomeUsage(alpha, "U02", "DEVELOPER", new Date(2026, 11, 2), 2, 40),
		createWelcomeUsage(alpha, "U03", "ALICE", new Date(2026, 11, 3), 10, 100),
		createWelcomeUsage(alpha, "U04", "BOB", new Date(2026, 11, 3), 10, 100),
		createWelcomeUsage(alpha, "U13", "CAROL", new Date(2026, 11, 3), 8, 80),
		createWelcomeUsage(beta, "U05", "DEVELOPER", new Date(2026, 11, 2), 10, 100),
		createWelcomeUsage(beta, "U06", "ALICE", new Date(2026, 11, 2), 8, 80),
		createWelcomeUsage(beta, "U07", "BOB", new Date(2026, 11, 2), 8, 80),
		createWelcomeUsage(beta, "U14", "CAROL", new Date(2026, 11, 2), 8, 80),
		createWelcomeUsage(gamma, "U08", "DEVELOPER", new Date(2026, 11, 1), 1, 26),
		createWelcomeUsage(gamma, "U09", "ALICE", new Date(2026, 11, 1), 10, 100),
		createWelcomeUsage(gamma, "U10", "BOB", new Date(2026, 11, 1), 10, 100),
		createWelcomeUsage(gamma, "U15", "CAROL", new Date(2026, 11, 1), 10, 100),
		createWelcomeUsage(newest, "U11", "DEVELOPER", new Date(2026, 10, 30), 2, 25),
		createWelcomeUsage(newest, "U16", "DANA", new Date(2026, 10, 30), 0, 0),
		createWelcomeUsage(privateQuiz, "U12", "ALICE", new Date(2026, 11, 5), 10, 100)
	];

	const result = buildWelcomePageData(quizzes, usages);

	assert.deepEqual(
		result.progressSummary,
		{mastered: 1, completed: 1, needsPractice: 2},
		"Entry Score is included while Passing Score is counted as Completed"
	);
	assert.strictEqual(result.continueLearning[0]?.TestId, alpha.TestId);
	assert.strictEqual(result.continueLearning[0]?.completionPercent, 80);
	assert.deepEqual(
		result.trendingQuizzes.map((quiz) => [quiz.Description, quiz.attendeeCount]),
		[
			["Alpha Quiz", 4],
			["Beta Quiz", 4],
			["Gamma Quiz", 4],
			["Newest Quiz", 2]
		],
		"Trending uses distinct attendees and excludes unpublished quizzes"
	);
	assert.deepEqual(
		result.recentlyAddedQuizzes.map((quiz) => quiz.Description),
		["Private Quiz", "Newest Quiz", "Gamma Quiz", "Beta Quiz", "Alpha Quiz"],
		"Recently published uses available owner-created unpublished quizzes"
	);
	assert.deepEqual(
		result.recentlyAddedQuizzes.map((quiz) => quiz.attendeeCount),
		[1, 2, 4, 4, 4],
		"Recently published cards include the number of distinct players"
	);
	assert.deepEqual(
		result.bestPlayers.map((player) => [player.Rank, player.SyncBy, player.Mastered, player.Completed]),
		[
			[1, "ALICE", 3, 1],
			[2, "BOB", 2, 1],
			[3, "CAROL", 1, 2],
			[4, "DEVELOPER", 1, 1]
		],
		"Best players are limited to four and rank by mastered, completed, then SyncBy"
	);
});

QUnit.test("limits trending and recently published quizzes to five in their respective order", function (assert) {
	const quizzes = Array.from({length: 6}, (_, index) =>
		createWelcomeQuiz(`${index + 1}`, `Quiz ${index + 1}`, new Date(2026, 11, index + 1), 3600000)
	);
	const usages = quizzes.flatMap((quiz, index) =>
		Array.from({length: 7 - index}, (_, userIndex) =>
			createWelcomeUsage(quiz, `U${index}-${userIndex}`, `USER${userIndex}`, "", 0, 0)
		)
	);
	const result = buildWelcomePageData(quizzes, usages);

	assert.deepEqual(result.trendingQuizzes.map((quiz) => quiz.TestId), ["1", "2", "3", "4", "5"]);
	assert.deepEqual(result.recentlyAddedQuizzes.map((quiz) => quiz.TestId), ["6", "5", "4", "3", "2"]);
});

QUnit.test("derives Welcome progress from question statuses when aggregate Usage values disagree", function (assert) {
	const quiz = createWelcomeQuiz("31", "Inconsistent aggregate Quiz", new Date(2026, 11, 1), 3600000);
	const masteredQuiz = createWelcomeQuiz("32", "Mastered with stale aggregates", new Date(2026, 11, 2), 3600000);
	const completedQuiz = createWelcomeQuiz("33", "Completed by backend percentage", new Date(2026, 11, 3), 3600000);
	const usage = createWelcomeUsage(
		quiz,
		"U31",
		"DEVELOPER",
		new Date(2026, 11, 2),
		10,
		60,
		["5", "5", "0", "0", "0", "0", "0", "0", "0", "0"]
	);
	const masteredUsage = createWelcomeUsage(
		masteredQuiz,
		"U32",
		"DEVELOPER",
		new Date(2026, 11, 3),
		2,
		20,
		["5", "5", "5", "5", "5", "5", "5", "5", "5", "5"]
	);
	const completedUsage = createWelcomeUsage(
		completedQuiz,
		"U33",
		"DEVELOPER",
		new Date(2026, 11, 4),
		0,
		80,
		["2", "2", "2", "2", "2", "2", "2", "2", "0", "0"]
	);
	const result = buildWelcomePageData(
		[quiz, masteredQuiz, completedQuiz],
		[usage, masteredUsage, completedUsage]
	);

	assert.deepEqual(result.progressSummary, {mastered: 1, completed: 1, needsPractice: 1});
	assert.deepEqual(result.achievements, {
		completedQuiz: true,
		masteredQuiz: true,
		publishedQuiz: true
	});
	const inProgressQuiz = result.continueLearning.find((item) => item.TestId === quiz.TestId);
	assert.strictEqual(inProgressQuiz?.completionPercent, 60);
	assert.strictEqual(inProgressQuiz?.completedQuestions, 2);
	assert.strictEqual(inProgressQuiz?.masteredQuestions, 2);
	assert.deepEqual(
		result.bestPlayers.map((player) => [player.Mastered, player.Completed]),
		[[1, 1]]
	);
});

QUnit.test("excludes quizzes with only one player from trending recommendations", function (assert) {
	const quiz = createWelcomeQuiz("30", "Single-player Quiz", new Date(2026, 11, 1), 3600000);
	const usage = createWelcomeUsage(quiz, "U30", "ALICE", new Date(2026, 11, 2), 1, 10);
	const result = buildWelcomePageData([quiz], [usage]);

	assert.deepEqual(result.trendingQuizzes, []);
	assert.strictEqual(result.recentlyAddedQuizzes[0]?.attendeeCount, 1);
});

QUnit.test("derives achievement status from current-user progress and currently published owned quizzes", function (assert) {
	const ownPublishedQuiz = createWelcomeQuiz("17", "Published by current user", new Date(2026, 11, 1), 3600000);
	const ownUnpublishedQuiz = createWelcomeQuiz(
		"18",
		"Unpublished by current user",
		new Date(2026, 11, 2),
		3600000,
		""
	);
	const otherPublishedQuiz = createWelcomeQuiz(
		"19",
		"Published by another user",
		new Date(2026, 11, 3),
		3600000
	);
	otherPublishedQuiz.UploadBy = "ALICE";

	const result = buildWelcomePageData(
		[ownPublishedQuiz, ownUnpublishedQuiz, otherPublishedQuiz],
		[
			createWelcomeUsage(
				ownPublishedQuiz,
				"U01",
				"DEVELOPER",
				new Date(2026, 11, 4),
				8,
				80
			),
			createWelcomeUsage(
				ownUnpublishedQuiz,
				"U02",
				"DEVELOPER",
				new Date(2026, 11, 4),
				10,
				100
			),
			createWelcomeUsage(
				otherPublishedQuiz,
				"U03",
				"ALICE",
				new Date(2026, 11, 4),
				10,
				100
			)
		]
	);

	assert.deepEqual(result.achievements, {
		completedQuiz: true,
		masteredQuiz: true,
		publishedQuiz: true
	});

	const lockedResult = buildWelcomePageData(
		[ownUnpublishedQuiz, otherPublishedQuiz],
		[
			createWelcomeUsage(
				ownUnpublishedQuiz,
				"U04",
				"DEVELOPER",
				new Date(2026, 11, 4),
				2,
				25
			),
			createWelcomeUsage(
				otherPublishedQuiz,
				"U05",
				"ALICE",
				new Date(2026, 11, 4),
				10,
				100
			)
		]
	);

	assert.deepEqual(lockedResult.achievements, {
		completedQuiz: false,
		masteredQuiz: false,
		publishedQuiz: false
	});
});

QUnit.test("rejects welcome statistics when expanded per-question progress is missing", function (assert) {
	const quiz = createWelcomeQuiz("17", "Quiz", new Date(2026, 11, 1), 3600000);
	const usage = createWelcomeUsage(quiz, "U01", "DEVELOPER", new Date(2026, 11, 2), 1, 20);
	usage.to_Usage_Details = undefined;

	assert.throws(
		() => buildWelcomePageData([quiz], [usage]),
		/Usage details were not expanded/,
		"Missing question progress is surfaced rather than inferred from aggregate fields"
	);
});

QUnit.test("rejects welcome statistics when Usage.Percentage is missing", function (assert) {
	const quiz = createWelcomeQuiz("17", "Quiz", new Date(2026, 11, 1), 3600000);
	const usage = createWelcomeUsage(quiz, "U01", "DEVELOPER", new Date(2026, 11, 2), 1, 20);
	usage.Percentage = null;

	assert.throws(
		() => buildWelcomePageData([quiz], [usage]),
		/Percentage is required/,
		"Missing backend completion percentages are surfaced instead of inferred"
	);
});

QUnit.test("loads Welcome statistics from the unfiltered Usage collection", function (assert) {
	const done = assert.async();
	const model = new ODataModel("/");
	model.metadataLoaded = () => Promise.resolve();
	model.read = (path, parameters) => {
		assert.strictEqual(path, "/Usage");
		assert.notOk(parameters?.filters, "The request includes Usage for all players");
		assert.deepEqual(parameters?.urlParameters, {
			$select: "SyncId,SyncBy,TestId,UploadOn,UploadAt,Percentage,LastOn,to_Usage_Details",
			$expand: "to_Usage_Details,to_Usage_Details/to_Usage_Questions"
		});
		if (parameters?.success) {
			Reflect.apply(parameters.success, undefined, [{results: []}, {}]);
		}
		return {abort: () => undefined};
	};

	const quizService = new QuizService(model);
	quizService.getCurrentUser = () => Promise.resolve("DEVELOPER");
	void new UsageService(model, quizService).getWelcomePageData([]).then(
		(data) => {
			assert.deepEqual(data.progressSummary, {mastered: 0, completed: 0, needsPractice: 0});
			assert.deepEqual(data.bestPlayers, []);
			done();
		},
		(error: unknown) => {
			assert.notOk(error, "The welcome Usage read should succeed");
			done();
		}
	);
});

