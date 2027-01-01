import DemoDataStore, {type DemoFixture, validateDemoFixture} from "io/github/eborzykh/quizstudio/service/DemoDataStore";
import DemoQuizService from "io/github/eborzykh/quizstudio/service/DemoQuizService";
import DemoUsageService from "io/github/eborzykh/quizstudio/service/DemoUsageService";
import type {UsageRecord} from "io/github/eborzykh/quizstudio/service/UsageService";

QUnit.module("Demo data services");

function createFixture(): DemoFixture {
	const uploadTime = {__edmType: "Edm.Time", ms: 3600000};
	const quiz = (testId: string, published: string, uploadBy: string, questions: number, parts = 0) => ({
		TestId: testId,
		Description: `Quiz ${testId}`,
		Upload_By_Name: uploadBy,
		UploadBy: uploadBy,
		UploadOn: "2026-01-01",
		UploadAt: uploadTime,
		Published: published,
		Part_Count: parts,
		Question_Count: questions
	});
	return validateDemoFixture({
		currentUser: "CURRENT",
		quizzes: [
			quiz("0001", "", "CURRENT", 1),
			quiz("0002", "X", "OTHER", 0),
			quiz("0003", "", "OTHER", 0),
			quiz("0004", "", "CURRENT", 0, 1)
		],
		parts: [{TestId: "0004", PartId: "01", Sort: "1", Description: "Part"}],
		questions: [{
			TestId: "0001",
			QuestionId: "0001",
			Question: "Text answer",
			Explanation: "",
			SortQuestion: "1",
			SortPart: "0",
			PartId: "0",
			PartDescription: "",
			to_Variant: {results: [{VariantId: "01", Variant: "Answer", Correct: ""}]}
		}],
		usage: [{
			SyncId: "0001",
			SyncBy: "OTHER",
			TestId: "0001",
			UploadOn: "2026-01-01",
			UploadAt: uploadTime,
			Total: 1,
			Percentage: 0,
			Correct: 0,
			Improved: 0,
			Incorrect: 0,
			Unanswered: 1,
			LastOn: "2026-01-01T10:00:00Z",
			questionProgress: [0]
		}, {
			SyncId: "0002",
			SyncBy: "CURRENT",
			TestId: "0002",
			UploadOn: "2026-01-01",
			UploadAt: uploadTime,
			Total: 0,
			Percentage: 0,
			Correct: 0,
			Improved: 0,
			Incorrect: 0,
			Unanswered: 0,
			LastOn: "2026-01-01T10:00:00Z",
			questionProgress: []
		}]
	});
}

function createStore(fixture: DemoFixture): DemoDataStore {
	const store = new DemoDataStore();
	store.getFixture = () => Promise.resolve(fixture);
	return store;
}

function getQuestionProgress(usage: UsageRecord, questionId: string): string | undefined {
	for (const detail of usage.to_Usage_Details?.results ?? []) {
		const question = detail.to_Usage_Questions?.results.find((item) => item.QuestionId === questionId);
		if (question) {
			return question.Progress;
		}
	}
	return undefined;
}

function runAsyncTest(assert: QUnit.Assert, callback: () => Promise<void>): void {
	const done = assert.async();
	void callback().then(
		() => done(),
		(error: unknown) => {
			assert.ok(false, error instanceof Error ? error.message : "The demo test failed.");
			done();
		}
	);
}

QUnit.test("accepts empty and variable fixture collections while retaining integrity checks", function (assert) {
	const empty = validateDemoFixture({currentUser: "CURRENT", quizzes: [], parts: [], questions: [], usage: []});
	assert.strictEqual(empty.quizzes.length, 0, "an empty library is valid");

	const fixture = createFixture();
	assert.strictEqual(fixture.quizzes.length, 4, "any number and mix of quizzes is allowed");
	assert.strictEqual(fixture.questions[0].to_Variant.results.length, 1, "text questions are supported");
	assert.strictEqual(fixture.usage.length, 2, "usage for an unpublished quiz and a zero-question quiz is valid");

	fixture.quizzes.forEach((quiz) => { quiz.Published = "X"; });
	assert.strictEqual(validateDemoFixture(fixture).quizzes.length, 4, "all quizzes may be published");
	fixture.quizzes.forEach((quiz) => { quiz.Published = ""; });
	assert.strictEqual(validateDemoFixture(fixture).quizzes.length, 4, "all quizzes may be unpublished");

	fixture.quizzes[0].Question_Count = 2;
	assert.throws(
		() => validateDemoFixture(fixture),
		/inconsistent question or part counts/,
		"declared counts must match the fixture"
	);
});

QUnit.test("rejects invalid references, variants, and zero-question usage totals", function (assert) {
	const missingQuiz = createFixture();
	missingQuiz.parts[0].TestId = "9999";
	assert.throws(() => validateDemoFixture(missingQuiz), /refers to missing quiz/);

	const invalidVariants = createFixture();
	invalidVariants.questions[0].to_Variant.results = [];
	assert.throws(() => validateDemoFixture(invalidVariants), /invalid answer variants/);

	const invalidUsage = createFixture();
	invalidUsage.usage[1].Percentage = 1;
	assert.throws(() => validateDemoFixture(invalidUsage), /inconsistent progress totals/);

	const duplicateUsageId = createFixture();
	duplicateUsageId.usage[1].SyncId = duplicateUsageId.usage[0].SyncId;
	assert.throws(() => validateDemoFixture(duplicateUsageId), /duplicate usage ID/);
});

QUnit.test("accepts multiple questions assigned to a part", function (assert) {
	const fixture = createFixture();
	fixture.quizzes[3].Question_Count = 2;
	const question = fixture.questions[0];
	fixture.questions.push(
		{...question, TestId: "0004", QuestionId: "0001", PartId: "01"},
		{...question, TestId: "0004", QuestionId: "0002", PartId: "01", SortQuestion: "2"}
	);
	assert.strictEqual(validateDemoFixture(fixture).questions.length, 3);
});

QUnit.test("reserves part ID 0 for questions without a part", function (assert) {
	const fixture = createFixture();
	fixture.parts[0].PartId = "0";
	assert.throws(() => validateDemoFixture(fixture), /reserved part ID 0/);
});

QUnit.test("maps and updates question progress in fixture order", function (assert) {
	runAsyncTest(assert, async () => {
		const fixture = createFixture();
		const question = fixture.questions[0];
		fixture.quizzes[3].Question_Count = 2;
		fixture.questions = [
			{...question, TestId: "0004", QuestionId: "0001", PartId: "01", SortQuestion: "10"},
			question,
			{...question, TestId: "0004", QuestionId: "0002", PartId: "01", SortQuestion: "2"}
		];
		fixture.usage.push({
			...fixture.usage[0],
			SyncId: "0003",
			SyncBy: "CURRENT",
			TestId: "0004",
			Total: 2,
			Percentage: 50,
			Correct: 1,
			Improved: 0,
			Incorrect: 1,
			Unanswered: 0,
			questionProgress: [1, 5]
		});
		const validated = validateDemoFixture(fixture);
		const store = createStore(validated);
		const getUsage = async (): Promise<UsageRecord> => {
			const usage = (await store.getUsageRecords()).find((item) => item.SyncId === "0003");
			if (!usage) {
				throw new Error("Expected demo usage was not found.");
			}
			return usage;
		};

		let usage = await getUsage();
		assert.strictEqual(getQuestionProgress(usage, "0001"), "1", "first question uses the first progress value");
		assert.strictEqual(getQuestionProgress(usage, "0002"), "5", "second question uses the second progress value");

		await store.updateQuestionProgress("0004", "0001", true);
		usage = await getUsage();
		assert.strictEqual(getQuestionProgress(usage, "0001"), "2", "updating the first question changes its progress");
		assert.strictEqual(getQuestionProgress(usage, "0002"), "5", "the other question remains unchanged");
		assert.deepEqual(validated.usage[2].questionProgress, [2, 5], "the fixture array retains question order");

		validated.usage.pop();
		await store.updateQuestionProgress("0004", "0002", true);
		const newUsage = (await store.getUsageRecords()).find((item) => item.TestId === "0004");
		if (!newUsage) {
			throw new Error("Expected new demo usage was not found.");
		}
		assert.strictEqual(getQuestionProgress(newUsage, "0001"), "0", "a new usage leaves the first question unanswered");
		assert.strictEqual(getQuestionProgress(newUsage, "0002"), "5", "a new usage updates the second question");
	});
});

QUnit.test("serves flexible quizzes and empty libraries", function (assert) {
	runAsyncTest(assert, async () => {
		const empty = validateDemoFixture({currentUser: "CURRENT", quizzes: [], parts: [], questions: [], usage: []});
		const emptyStore = createStore(empty);
		const emptyQuizService = new DemoQuizService(emptyStore);
		const emptyUsageService = new DemoUsageService(emptyStore, emptyQuizService);
		assert.deepEqual(await emptyQuizService.getQuizzes(), []);
		assert.deepEqual((await emptyUsageService.getWelcomePageData([])).bestPlayers, []);

		const store = createStore(createFixture());
		const service = new DemoQuizService(store);
		const quizzes = await service.getQuizzes();
		assert.deepEqual(quizzes.map((quiz) => quiz.TestId), ["0001", "0002", "0004"]);
		assert.strictEqual((await service.getParts("0004")).length, 1, "a quiz can have parts without questions");
		assert.deepEqual(await service.getQuestions("0002"), [], "a quiz can have no questions");
		await service.publishQuiz("0001");
		assert.strictEqual((await service.getQuiz("0001"))?.Published, "X");
		await service.unpublishQuiz("0001");
		assert.strictEqual((await service.getQuiz("0001"))?.Published, "");

		const usageService = new DemoUsageService(store, service);
		const welcome = await usageService.getWelcomePageData(await service.getQuizzes());
		assert.strictEqual(welcome.progressSummary.mastered, 0, "zero-question usage is not mastered");
		assert.strictEqual(welcome.progressSummary.completed, 0, "zero-question usage is not completed");
		assert.strictEqual(welcome.bestPlayers.find((player) => player.SyncBy === "OTHER")?.Mastered, 0);
	});
});

QUnit.test("updates progress for an unseeded user according to demo rules", function (assert) {
	runAsyncTest(assert, async () => {
		const fixture = createFixture();
		fixture.usage[0].SyncId = "9999999999999999999999999";
		const store = createStore(validateDemoFixture(fixture));
		const service = new DemoQuizService(store);
		const progress = async (): Promise<string | undefined> => {
			const usage = (await store.getUsageRecords()).find(
				(item) => item.SyncBy === "CURRENT" && item.TestId === "0001"
			);
			return usage && getQuestionProgress(usage, "0001");
		};

		await service.setQuestionCorrect("0001", "0001");
		assert.strictEqual(await progress(), "5", "a first correct answer is mastered");
		assert.ok((await store.getUsageRecords()).some(
			(item) => item.SyncId === "10000000000000000000000000" && item.SyncBy === "CURRENT"
		), "new usage IDs remain unique even with large fixture IDs");
		await service.setQuestionIncorrect("0001", "0001");
		assert.strictEqual(await progress(), "1", "an incorrect answer resets progress");
		for (const expected of ["2", "3", "4", "5", "5"]) {
			await service.setQuestionCorrect("0001", "0001");
			assert.strictEqual(await progress(), expected);
		}
	});
});

QUnit.test("loads the shipped fixture", function (assert) {
	runAsyncTest(assert, async () => {
		const path = sap.ui.require.toUrl("io/github/eborzykh/quizstudio/testdata/demoData.json");
		const response = await fetch(path, {cache: "no-store"});
		assert.ok(response.ok, "the demo fixture is available");
		const fixture = validateDemoFixture(await response.json());
		assert.ok(fixture.currentUser.length > 0, "the shipped fixture is valid");
	});
});
