import QuizService, {
	hasPartAssignment,
	type AIQuizCloneParameters,
	type AIQuizCreateParameters,
	type Quiz,
	type QuizQuestion,
	type QuizSession,
	type TriviaQuizParameters
} from "io/github/eborzykh/quizstudio/service/QuizService";
import ODataModel from "sap/ui/model/odata/v2/ODataModel";

QUnit.module("Quiz service");

QUnit.test("loads and shares the current backend user", function (assert) {
	const done = assert.async();
	const model = new ODataModel("/");
	let reads = 0;
	model.metadataLoaded = () => Promise.resolve();
	model.read = (path, parameters) => {
		reads += 1;
		assert.strictEqual(path, "/Current_User");
		assert.deepEqual(parameters?.urlParameters, {$top: "2"});
		if (parameters?.success) {
			Reflect.apply(parameters.success, undefined, [{results: [{UserId: "ALICE"}]}, {}]);
		}
		return {abort: () => undefined};
	};
	const service = new QuizService(model);
	void Promise.all([service.getCurrentUser(), service.getCurrentUser()])
		.then(async (users) => {
			assert.deepEqual(users, ["ALICE", "ALICE"]);
			assert.strictEqual(await service.getCurrentUser(), "ALICE");
			assert.strictEqual(reads, 1, "concurrent and subsequent calls share the result");
		})
		.then(done, (error: unknown) => {
			assert.notOk(error, "current user should load");
			done();
		});
});

QUnit.test("rejects invalid current user responses and retries after failure", function (assert) {
	const done = assert.async();
	const model = new ODataModel("/");
	const responses = [
		{results: []},
		{results: [{UserId: "ALICE"}, {UserId: "BOB"}]},
		{results: [{UserId: "  "}]},
		{results: [{UserId: "ALICE"}], __next: "more"},
		{results: [{UserId: "BOB"}]}
	];
	model.metadataLoaded = () => Promise.resolve();
	model.read = (_path, parameters) => {
		if (parameters?.success) {
			Reflect.apply(parameters.success, undefined, [responses.shift(), {}]);
		}
		return {abort: () => undefined};
	};
	const service = new QuizService(model);
	void (async () => {
		for (let index = 0; index < 4; index += 1) {
			await service.getCurrentUser().then(
				() => assert.ok(false, "invalid response must be rejected"),
				(error: unknown) => assert.ok(
					error instanceof Error && error.message.includes("exactly one valid user ID"),
					"invalid response is reported"
				)
			);
		}
		assert.strictEqual(await service.getCurrentUser(), "BOB", "a later request can succeed");
	})().then(done, (error: unknown) => {
		assert.notOk(error, "a later request should succeed");
		done();
	});
});

QUnit.test("uses the backend user to filter quiz reads", function (assert) {
	const done = assert.async();
	const model = new ODataModel("/");
	model.metadataLoaded = () => Promise.resolve();
	model.read = (path, parameters) => {
		if (path === "/Current_User") {
			Reflect.apply(parameters?.success, undefined, [{results: [{UserId: "ALICE"}]}, {}]);
		} else {
			assert.strictEqual(path, "/Quiz");
			const filters = JSON.stringify(parameters?.filters);
			assert.ok(filters.includes("ALICE"), "the filter uses the returned ID");
			assert.notOk(filters.includes("DEVELOPER"), "the filter does not use a fixed ID");
			Reflect.apply(parameters?.success, undefined, [{results: []}, {}]);
		}
		return {abort: () => undefined};
	};
	const service = new QuizService(model);
	void Promise.all([service.getQuizzes(), service.getQuiz("0001")]).then(
		() => done(),
		(error: unknown) => {
			assert.notOk(error, "quiz reads should succeed");
			done();
		}
	);
});

QUnit.test("calls publish and unpublish as POST actions with the quiz key", function (assert) {
	const done = assert.async();
	const model = new ODataModel("/");
	const calls: {name: string; method: string | undefined; urlParameters: Record<string, string> | undefined}[] = [];
	model.metadataLoaded = () => Promise.resolve();
	model.callFunction = (name, parameters) => {
		calls.push({
			name,
			method: parameters?.method,
			urlParameters: parameters?.urlParameters
		});
		return {
			contextCreated: () => Promise.reject(new Error("Mocked action response")),
			abort: () => undefined
		};
	};

	const service = new QuizService(model);
	void Promise.all([
		service.publishQuiz("1234").then(
			() => "",
			(error: unknown) => (error instanceof Error ? error.message : "")
		),
		service.unpublishQuiz("1234").then(
			() => "",
			(error: unknown) => (error instanceof Error ? error.message : "")
		)
	]).then((errors) => {
		assert.deepEqual(calls, [
			{name: "/Publish", method: "POST", urlParameters: {TestId: "1234"}},
			{name: "/Unpublish", method: "POST", urlParameters: {TestId: "1234"}}
		]);
		assert.deepEqual(errors, ["Mocked action response", "Mocked action response"]);
		done();
	});
});

QUnit.test("records correct and incorrect question activities as POST actions", function (assert) {
	const done = assert.async();
	const model = new ODataModel("/");
	const calls: {name: string; method: string | undefined; urlParameters: Record<string, string> | undefined}[] = [];
	model.metadataLoaded = () => Promise.resolve();
	model.callFunction = (name, parameters) => {
		calls.push({
			name,
			method: parameters?.method,
			urlParameters: parameters?.urlParameters
		});
		const resultName = name.slice(1);
		if (parameters?.success) {
			Reflect.apply(parameters.success, undefined, [{[resultName]: {IsInvalid: false}}, {}]);
		}
		return {
			contextCreated: () => Promise.reject(new Error("Unused function context")),
			abort: () => undefined
		};
	};

	const service = new QuizService(model);
	void Promise.all([
		service.setQuestionCorrect("0001", "0002"),
		service.setQuestionIncorrect("0001", "0003")
	]).then(
		() => {
			assert.deepEqual(calls, [
				{
					name: "/activitySetCorrect",
					method: "POST",
					urlParameters: {TestId: "0001", QuestionId: "0002"}
				},
				{
					name: "/activitySetIncorrect",
					method: "POST",
					urlParameters: {TestId: "0001", QuestionId: "0003"}
				}
			]);
			done();
		},
		(error: unknown) => {
			assert.notOk(error, "question activity imports complete successfully");
			done();
		}
	);
});

QUnit.test("rejects a question activity when the service reports an invalid update", function (assert) {
	const done = assert.async();
	const model = new ODataModel("/");
	model.metadataLoaded = () => Promise.resolve();
	model.callFunction = (name, parameters) => {
		if (parameters?.success) {
			Reflect.apply(parameters.success, undefined, [{[name.slice(1)]: {IsInvalid: true}}, {}]);
		}
		return {
			contextCreated: () => Promise.reject(new Error("Unused function context")),
			abort: () => undefined
		};
	};

	const service = new QuizService(model);
	void service.setQuestionCorrect("0001", "0002").then(
		() => {
			assert.notOk(true, "an invalid question activity must be rejected");
			done();
		},
		(error: unknown) => {
			assert.strictEqual(
				error instanceof Error ? error.message : "",
				"activitySetCorrect rejected the learning progress update."
			);
			done();
		}
	);
});

QUnit.test("loads AI defaults and sends the AI action parameters", function (assert) {
	const done = assert.async();
	const model = new ODataModel("/");
	const calls: {name: string; method: string | undefined; urlParameters: Record<string, string> | undefined}[] = [];
	const quiz: Quiz = {
		TestId: "0002",
		Description: "Generated quiz",
		Upload_By_Name: "Quiz Author",
		UploadBy: "DEVELOPER",
		UploadOn: null,
		UploadAt: null,
		Published: "",
		Part_Count: 0,
		Question_Count: 10
	};
	model.metadataLoaded = () => Promise.resolve();
	model.callFunction = (name, parameters) => {
		calls.push({
			name,
			method: parameters?.method,
			urlParameters: parameters?.urlParameters
		});
		const response: Record<string, object> = {
			"/GetDfltsFor_AIQuizCreate": {
				GetDfltsFor_AIQuizCreate: {
					p_Name: "AI Quiz",
					p_Topic: "Topic",
					p_Count: 10,
					p_Key: "",
					p_Model: "model"
				}
			},
			"/GetDfltsFor_AIQuizClone": {
				GetDfltsFor_AIQuizClone: {
					p_Name: "Clone",
					p_Count: 10,
					p_Difficulty: "",
					p_Progress: "",
					p_Key: "",
					p_Model: "model"
				}
			},
			"/AIQuizCreate": {AIQuizCreate: quiz},
			"/AIQuizClone": {AIQuizClone: quiz}
		};
		if (parameters?.success) {
			Reflect.apply(parameters.success, undefined, [response[name], {}]);
		}
		return {
			contextCreated: () => Promise.reject(new Error("Unused function context")),
			abort: () => undefined
		};
	};

	const createParameters: AIQuizCreateParameters = {
		p_Name: "Created",
		p_Topic: "Topic",
		p_Count: 12,
		p_Key: "test-api-key",
		p_Model: "model"
	};
	const cloneParameters: AIQuizCloneParameters = {
		p_Name: "Cloned",
		p_Count: 8,
		p_Difficulty: "harder",
		p_Progress: "global",
		p_Key: "test-api-key",
		p_Model: "model"
	};
	const service = new QuizService(model);
	void Promise.all([
		service.getAIQuizCreateDefaults(),
		service.getAIQuizCloneDefaults("0001"),
		service.createAIQuiz(createParameters),
		service.cloneAIQuiz("0001", cloneParameters)
	]).then(
		([createDefaults, cloneDefaults, createdQuiz, clonedQuiz]) => {
			assert.strictEqual(createDefaults.p_Name, "AI Quiz");
			assert.strictEqual(cloneDefaults.p_Name, "Clone");
			assert.strictEqual(createdQuiz?.TestId, "0002");
			assert.strictEqual(clonedQuiz?.TestId, "0002");
			assert.deepEqual(calls, [
				{name: "/GetDfltsFor_AIQuizCreate", method: "GET", urlParameters: {}},
				{name: "/GetDfltsFor_AIQuizClone", method: "GET", urlParameters: {TestId: "0001"}},
				{
					name: "/AIQuizCreate",
					method: "POST",
					urlParameters: {
						p_Name: "Created",
						p_Topic: "Topic",
						p_Count: "12",
						p_Key: "test-api-key",
						p_Model: "model"
					}
				},
				{
					name: "/AIQuizClone",
					method: "POST",
					urlParameters: {
						TestId: "0001",
						p_Name: "Cloned",
						p_Count: "8",
						p_Difficulty: "harder",
						p_Progress: "global",
						p_Key: "test-api-key",
						p_Model: "model"
					}
				}
			]);
			done();
		},
		(error: unknown) => {
			assert.notOk(error, "AI function imports complete successfully");
			done();
		}
	);
});

QUnit.test("handles AI creation entities and missing quiz IDs", function (assert) {
	const done = assert.async();
	const model = new ODataModel("/");
	const responses: unknown[] = [
		{TestId: "0042", Description: "Created quiz"},
		{AIQuizCreate: {TestId: "0043"}},
		{},
		{AIQuizCreate: null},
		{TestId: "  "},
		null
	];
	let calls = 0;
	model.metadataLoaded = () => Promise.resolve();
	model.callFunction = (_name, parameters) => {
		const response = responses[calls++];
		if (parameters?.success) {
			Reflect.apply(parameters.success, undefined, [response, {}]);
		}
		return {
			contextCreated: () => Promise.reject(new Error("Unused function context")),
			abort: () => undefined
		};
	};

	const service = new QuizService(model);
	const parameters: AIQuizCreateParameters = {
		p_Name: "Created",
		p_Topic: "Topic",
		p_Count: 10,
		p_Key: "test-api-key",
		p_Model: "model"
	};
	void Promise.all(responses.map(() => service.createAIQuiz(parameters))).then(
		(results) => {
			assert.deepEqual(results, [
				{TestId: "0042"},
				{TestId: "0043"},
				undefined,
				undefined,
				undefined,
				undefined
			]);
			assert.strictEqual(calls, responses.length, "Each creation request is sent only once");
			done();
		},
		(error: unknown) => {
			assert.notOk(error, "Successful responses are handled");
			done();
		}
	);
});

QUnit.test("propagates AI creation errors without retrying", function (assert) {
	const done = assert.async();
	const model = new ODataModel("/");
	let calls = 0;
	model.metadataLoaded = () => Promise.resolve();
	model.callFunction = (_name, parameters) => {
		calls += 1;
		if (parameters?.error) {
			Reflect.apply(parameters.error, undefined, [{message: "Request timed out"}]);
		}
		return {
			contextCreated: () => Promise.reject(new Error("Unused function context")),
			abort: () => undefined
		};
	};

	const service = new QuizService(model);
	void service.createAIQuiz({
		p_Name: "Created",
		p_Topic: "Topic",
		p_Count: 10,
		p_Key: "test-api-key",
		p_Model: "model"
	}).then(
		() => {
			assert.ok(false, "The error must be propagated");
			done();
		},
		(error: unknown) => {
			assert.strictEqual(error instanceof Error ? error.message : "", "Request timed out");
			assert.strictEqual(calls, 1, "The request was not retried");
			done();
		}
	);
});

QUnit.test("handles clone and Trivia action responses without retrying", function (assert) {
	const done = assert.async();
	const model = new ODataModel("/");
	const calls: Record<string, number> = {};
	model.metadataLoaded = () => Promise.resolve();
	model.callFunction = (name, parameters) => {
		const index = calls[name] ?? 0;
		calls[name] = index + 1;
		if (index === 6 && parameters?.error) {
			Reflect.apply(parameters.error, undefined, [{message: "Request timed out"}]);
		} else if (parameters?.success) {
			const response = [
				{TestId: "0042"},
				{[name.slice(1)]: {TestId: "0043"}},
				{TestId: " "},
				{},
				{TestId: null},
				{[name.slice(1)]: null}
			][index];
			Reflect.apply(parameters.success, undefined, [response, {}]);
		}
		return {
			contextCreated: () => Promise.reject(new Error("Unused function context")),
			abort: () => undefined
		};
	};

	const service = new QuizService(model);
	const cloneParameters: AIQuizCloneParameters = {
		p_Name: "Clone",
		p_Count: 5,
		p_Difficulty: "",
		p_Progress: "",
		p_Key: "test-api-key",
		p_Model: "model"
	};
	const triviaParameters: TriviaQuizParameters = {p_Name: "Trivia", p_Count: 5};
	const actions = [
		() => service.cloneAIQuiz("0001", cloneParameters),
		() => service.createTriviaQuiz(triviaParameters)
	];
	const results = actions.flatMap((action) =>
		Array.from({length: 7}, () => action().then(
			(result) => result,
			(error: unknown) => error instanceof Error ? error.message : ""
		))
	);
	void Promise.all(results).then((values) => {
		assert.deepEqual(values, [
			{TestId: "0042"}, {TestId: "0043"}, undefined, undefined, undefined, undefined, "Request timed out",
			{TestId: "0042"}, {TestId: "0043"}, undefined, undefined, undefined, undefined, "Request timed out"
		]);
		assert.deepEqual(calls, {"/AIQuizClone": 7, "/triviaQuiz": 7}, "Each request is sent only once");
		done();
	});
});

QUnit.test("loads Trivia defaults and omits optional action parameters when unset", function (assert) {
	const done = assert.async();
	const model = new ODataModel("/");
	const calls: {name: string; method: string | undefined; urlParameters: Record<string, string> | undefined}[] = [];
	const quiz: Quiz = {
		TestId: "0003",
		Description: "Trivia quiz",
		Upload_By_Name: "Quiz Author",
		UploadBy: "DEVELOPER",
		UploadOn: null,
		UploadAt: null,
		Published: "",
		Part_Count: 0,
		Question_Count: 10
	};
	model.metadataLoaded = () => Promise.resolve();
	model.callFunction = (name, parameters) => {
		calls.push({
			name,
			method: parameters?.method,
			urlParameters: parameters?.urlParameters
		});
		const response: Record<string, object> = {
			"/GetDfltsFor_triviaQuiz": {
				GetDfltsFor_triviaQuiz: {
					p_Name: "Trivia Quiz",
					p_Category: "9",
					p_Difficulty: "easy",
					p_Count: 10
				}
			},
			"/triviaQuiz": {triviaQuiz: quiz}
		};
		if (parameters?.success) {
			Reflect.apply(parameters.success, undefined, [response[name], {}]);
		}
		return {
			contextCreated: () => Promise.reject(new Error("Unused function context")),
			abort: () => undefined
		};
	};

	const service = new QuizService(model);
	const selectedParameters: TriviaQuizParameters = {
		p_Name: "Selected Trivia",
		p_Category: "9",
		p_Difficulty: "easy",
		p_Count: 10
	};
	void Promise.all([
		service.getTriviaQuizDefaults(),
		service.createTriviaQuiz(selectedParameters),
		service.createTriviaQuiz({p_Name: "Default Trivia", p_Count: 5})
	]).then(
		([defaults, selectedQuiz, defaultQuiz]) => {
			assert.strictEqual(defaults.p_Category, "9");
			assert.strictEqual(selectedQuiz?.TestId, "0003");
			assert.strictEqual(defaultQuiz?.TestId, "0003");
			assert.deepEqual(calls, [
				{name: "/GetDfltsFor_triviaQuiz", method: "GET", urlParameters: {}},
				{
					name: "/triviaQuiz",
					method: "POST",
					urlParameters: {
						p_Name: "Selected Trivia",
						p_Count: "10",
						p_Category: "9",
						p_Difficulty: "easy"
					}
				},
				{
					name: "/triviaQuiz",
					method: "POST",
					urlParameters: {
						p_Name: "Default Trivia",
						p_Count: "5"
					}
				}
			]);
			done();
		},
		(error: unknown) => {
			assert.notOk(error, "Trivia function imports complete successfully");
			done();
		}
	);
});

QUnit.test("treats the zero PartId sentinel as an unassigned question", function (assert) {
	assert.notOk(hasPartAssignment("0"));
	assert.notOk(hasPartAssignment(""));
	assert.notOk(hasPartAssignment(null));
	assert.ok(hasPartAssignment("1"));
});

function createSingleChoiceSession(questionCount: number, correctCount: number): QuizSession {
	const questions: QuizQuestion[] = Array.from({length: questionCount}, (_, index) => ({
		TestId: "1",
		QuestionId: String(index + 1),
		Question: `Question ${index + 1}`,
		Explanation: "",
		SortQuestion: String(index + 1),
		to_Variant: {
			results: [
				{VariantId: "1", Variant: "Correct", Correct: "X"},
				{VariantId: "2", Variant: "Incorrect", Correct: ""}
			]
		}
	}));
	const answers = questions.reduce<Record<string, string[]>>((result, question, index) => {
		result[question.QuestionId] = [index < correctCount ? "1" : "2"];
		return result;
	}, {});

	return {
		quiz: {
			TestId: "1",
			Description: "Quiz",
			Upload_By_Name: "Quiz Author",
			UploadBy: "DEVELOPER",
			UploadOn: null,
			UploadAt: null,
			Published: "",
			Part_Count: 1,
			Question_Count: questionCount
		},
		mode: "learning",
		timeLimitMinutes: 0,
		questions,
		answers,
		textAnswers: {},
		feedback: {},
		selectedPartIds: []
	};
}

QUnit.test("scores unanswered and multi-select questions against all correct variants", function (assert) {
	const session: QuizSession = {
		quiz: {
			TestId: "1",
			Description: "Quiz",
			Upload_By_Name: "Quiz Author",
			UploadBy: "DEVELOPER",
			UploadOn: null,
			UploadAt: null,
			Published: "",
			Part_Count: 1,
			Question_Count: 3
		},
		mode: "learning",
		timeLimitMinutes: 0,
		questions: [
			{
				TestId: "1",
				QuestionId: "1",
				Question: "Select both correct answers",
				Explanation: "",
				SortQuestion: "1",
				to_Variant: {
					results: [
						{VariantId: "1", Variant: "First", Correct: "X"},
						{VariantId: "2", Variant: "Second", Correct: "X"},
						{VariantId: "3", Variant: "Other", Correct: ""}
					]
				}
			},
			{
				TestId: "1",
				QuestionId: "2",
				Question: "Unanswered question",
				Explanation: "",
				SortQuestion: "2",
				to_Variant: {
					results: [{VariantId: "1", Variant: "Answer", Correct: "X"}]
				}
			},
			{
				TestId: "1",
				QuestionId: "3",
				Question: "Incorrectly answered question",
				Explanation: "",
				SortQuestion: "3",
				to_Variant: {
					results: [
						{VariantId: "1", Variant: "Correct", Correct: "X"},
						{VariantId: "2", Variant: "Incorrect", Correct: ""}
					]
				}
			}
		],
		answers: {
			"1": ["1", "2"],
			"3": ["2"]
		},
		textAnswers: {},
		feedback: {},
		selectedPartIds: []
	};

	const result = QuizService.evaluateSession(session);

	assert.strictEqual(result.correctCount, 1);
	assert.strictEqual(result.incorrectCount, 1);
	assert.strictEqual(result.unansweredCount, 1);
	assert.strictEqual(result.totalCount, 3);
	assert.strictEqual(result.scorePercent, 33);
	assert.strictEqual(result.passed, false);
	assert.strictEqual(result.questions[0].isCorrect, true);
	assert.strictEqual(result.questions[1].answered, false);
});

QUnit.test("uses the exact 80 percent pass threshold", function (assert) {
	const exactThreshold = QuizService.evaluateSession(createSingleChoiceSession(5, 4));
	const roundedUpButBelowThreshold = QuizService.evaluateSession(createSingleChoiceSession(49, 39));

	assert.strictEqual(exactThreshold.scorePercent, 80);
	assert.strictEqual(exactThreshold.passed, true);
	assert.strictEqual(roundedUpButBelowThreshold.scorePercent, 80);
	assert.strictEqual(roundedUpButBelowThreshold.passed, false);
});

QUnit.test("counts answered questions, including text and deselected answers", function (assert) {
	const session = createSingleChoiceSession(3, 3);
	session.questions[2].to_Variant.results = [{VariantId: "1", Variant: "Answer", Correct: "X"}];
	session.answers = {"1": ["1"], "2": [], "3": []};
	session.textAnswers = {"3": "  "};
	assert.strictEqual(QuizService.getAnsweredQuestionCount(session), 1);
	session.textAnswers["3"] = " answer ";
	assert.strictEqual(QuizService.getAnsweredQuestionCount(session), 2);
	session.answers["1"] = [];
	assert.strictEqual(QuizService.getAnsweredQuestionCount(session), 1);
});

QUnit.test("creates an exam session with the selected question count and time limit", function (assert) {
	const source = createSingleChoiceSession(5, 4);
	const session = QuizService.createSession(source.quiz, source.questions, {
		mode: "exam",
		questionCount: 2,
		timeLimitMinutes: 15
	});

	assert.strictEqual(session.mode, "exam");
	assert.strictEqual(session.questions.length, 2);
	assert.strictEqual(session.timeLimitMinutes, 15);
});

QUnit.test("shuffles unmarked options once per session and preserves sequence-marked options", function (assert) {
	const quiz: Quiz = {
		TestId: "1",
		Description: "Quiz",
		Upload_By_Name: "Quiz Author",
		UploadBy: "DEVELOPER",
		UploadOn: null,
		UploadAt: null,
		Published: "",
		Part_Count: 0,
		Question_Count: 1
	};
	const unmarkedQuestion: QuizQuestion = {
		TestId: "1",
		QuestionId: "1",
		Question: "Choose an answer",
		Explanation: "",
		SortQuestion: "1",
		to_Variant: {
			results: [
				{VariantId: "1", Variant: "First", Correct: "X"},
				{VariantId: "2", Variant: "Second", Correct: ""},
				{VariantId: "3", Variant: "Third", Correct: ""}
			]
		}
	};
	const markedQuestion: QuizQuestion = {
		...unmarkedQuestion,
		to_Variant: {
			results: [
				{VariantId: "1", Variant: "1. First", Correct: "X"},
				{VariantId: "2", Variant: "2. Second", Correct: ""},
				{VariantId: "3", Variant: "3. Third", Correct: ""}
			]
		}
	};
	const unmarkedSession = QuizService.createSession(
		quiz,
		[unmarkedQuestion],
		{mode: "learning"},
		() => 0
	);
	const markedSession = QuizService.createSession(
		quiz,
		[markedQuestion],
		{mode: "learning"},
		() => 0
	);
	const service = new QuizService(new ODataModel("/"));
	const unmarkedValues = unmarkedSession.questions[0]?.to_Variant.results.map((variant) => variant.Variant);
	const repeatedViewValues = service.getQuestionView(unmarkedSession, 0)?.variants.map(
		(variant) => variant.Variant
	);
	const markedValues = markedSession.questions[0]?.to_Variant.results.map((variant) => variant.Variant);

	assert.deepEqual(unmarkedValues, ["Second", "Third", "First"]);
	assert.deepEqual(repeatedViewValues, unmarkedValues, "Question views keep the session option order");
	assert.deepEqual(markedValues, ["1. First", "2. Second", "3. Third"]);
});

QUnit.test("orders learning questions by progress groups, with missing progress first", function (assert) {
	const questions = createSingleChoiceSession(4, 0).questions;
	const progress = {
		[`1\u00002`]: 1,
		[`1\u00003`]: 3,
		[`1\u00004`]: 5
	};
	const ordered = QuizService.orderLearningQuestions(questions, progress, () => 0.5);

	assert.deepEqual(
		ordered.map((question) => question.QuestionId),
		["1", "2", "3", "4"]
	);
});

QUnit.test("marks a partially selected multi-select answer incorrect", function (assert) {
	const session: QuizSession = {
		quiz: {
			TestId: "1",
			Description: "Quiz",
			Upload_By_Name: "Quiz Author",
			UploadBy: "DEVELOPER",
			UploadOn: null,
			UploadAt: null,
			Published: "",
			Part_Count: 1,
			Question_Count: 1
		},
		mode: "learning",
		timeLimitMinutes: 0,
		questions: [
			{
				TestId: "1",
				QuestionId: "1",
				Question: "Select both answers",
				Explanation: "",
				SortQuestion: "1",
				to_Variant: {
					results: [
						{VariantId: "1", Variant: "First", Correct: "X"},
						{VariantId: "2", Variant: "Second", Correct: "X"}
					]
				}
			}
		],
		answers: {"1": ["1"]},
		textAnswers: {},
		feedback: {},
		selectedPartIds: []
	};

	assert.strictEqual(QuizService.evaluateSession(session).questions[0].isCorrect, false);
});

QUnit.test("recognizes single-choice and text-answer questions", function (assert) {
	const singleChoiceQuestion: QuizQuestion = {
		TestId: "1",
		QuestionId: "1",
		Question: "Choose one answer",
		Explanation: "",
		SortQuestion: "1",
		to_Variant: {
			results: [
				{VariantId: "1", Variant: "Correct", Correct: "X"},
				{VariantId: "2", Variant: "Incorrect", Correct: ""}
			]
		}
	};
	const textQuestion: QuizQuestion = {
		TestId: "1",
		QuestionId: "2",
		Question: "Enter the answer",
		Explanation: "",
		SortQuestion: "2",
		to_Variant: {
			results: [{VariantId: "1", Variant: "OpenUI5", Correct: ""}]
		}
	};

	assert.strictEqual(QuizService.getAnswerType(singleChoiceQuestion), "singleChoice");
	assert.strictEqual(QuizService.getAnswerType(textQuestion), "text");
});

QUnit.test("grades a text answer against the only Variant value", function (assert) {
	const session: QuizSession = {
		quiz: {
			TestId: "1",
			Description: "Quiz",
			Upload_By_Name: "Quiz Author",
			UploadBy: "DEVELOPER",
			UploadOn: null,
			UploadAt: null,
			Published: "",
			Part_Count: 1,
			Question_Count: 1
		},
		mode: "learning",
		timeLimitMinutes: 0,
		questions: [
			{
				TestId: "1",
				QuestionId: "1",
				Question: "Enter the answer",
				Explanation: "",
				SortQuestion: "1",
				to_Variant: {
					results: [{VariantId: "1", Variant: "OpenUI5", Correct: ""}]
				}
			}
		],
		answers: {},
		textAnswers: {"1": " OpenUI5 "},
		feedback: {},
		selectedPartIds: []
	};

	const result = QuizService.evaluateSession(session);
	assert.strictEqual(result.questions[0].answered, true);
	assert.strictEqual(result.questions[0].isCorrect, true);
	assert.strictEqual(result.questions[0].selectedAnswerText, "OpenUI5");
});

QUnit.test("compares text answers without case sensitivity", function (assert) {
	const session: QuizSession = {
		...createSingleChoiceSession(1, 0),
		questions: [
			{
				TestId: "1",
				QuestionId: "1",
				Question: "Enter the answer",
				Explanation: "",
				SortQuestion: "1",
				to_Variant: {
					results: [{VariantId: "1", Variant: "OpenUI5", Correct: ""}]
				}
			}
		],
		textAnswers: {"1": " openui5 "}
	};

	assert.strictEqual(QuizService.evaluateSession(session).questions[0].isCorrect, true);
});

QUnit.test("locks learning answers after evaluation", function (assert) {
	const source = createSingleChoiceSession(1, 0);
	const service = new QuizService(new ODataModel("/"));
	const evaluated = service.evaluateAnswer(source, "1");
	const updated = service.setAnswer(evaluated, "1", "1", true);

	assert.deepEqual(updated.answers["1"], ["2"]);
	assert.strictEqual(updated.feedback["1"], "incorrect");
});

QUnit.test("does not count a blank text answer as correct", function (assert) {
	const session: QuizSession = {
		quiz: {
			TestId: "1",
			Description: "Quiz",
			Upload_By_Name: "Quiz Author",
			UploadBy: "DEVELOPER",
			UploadOn: null,
			UploadAt: null,
			Published: "",
			Part_Count: 1,
			Question_Count: 1
		},
		mode: "learning",
		timeLimitMinutes: 0,
		questions: [
			{
				TestId: "1",
				QuestionId: "1",
				Question: "Enter the answer",
				Explanation: "",
				SortQuestion: "1",
				to_Variant: {
					results: [{VariantId: "1", Variant: "", Correct: ""}]
				}
			}
		],
		answers: {},
		textAnswers: {},
		feedback: {},
		selectedPartIds: []
	};

	const result = QuizService.evaluateSession(session);

	assert.strictEqual(result.questions[0].answered, false);
	assert.strictEqual(result.questions[0].isCorrect, false);
	assert.strictEqual(result.incorrectCount, 0);
	assert.strictEqual(result.unansweredCount, 1);
});
