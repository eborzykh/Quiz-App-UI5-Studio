import Play from "io/github/eborzykh/quizstudio/controller/Play.controller";
import type {QuizSession} from "io/github/eborzykh/quizstudio/service/QuizService";
import MessageBox from "sap/m/MessageBox";
import MessageToast from "sap/m/MessageToast";
import UI5Event from "sap/ui/base/Event";
import Router from "sap/ui/core/routing/Router";
import JSONModel from "sap/ui/model/json/JSONModel";

QUnit.module("Quiz play controller");

QUnit.test("advances correct answers after two seconds despite a slow or failed progress update", function (assert) {
	const done = assert.async();
	let resolveSlowUpdate: (() => void) | undefined;
	const slowUpdate = new Promise<void>((resolve) => {
		resolveSlowUpdate = resolve;
	});
	const scenarios = [slowUpdate, Promise.reject(new Error("Update failed"))].map((update) => {
		const model = new JSONModel({
			mode: "learning",
			busy: false,
			currentQuestionIndex: 0,
			currentQuestion: {QuestionId: "1", TestId: "1", hasAnswer: true},
			feedback: {}
		});
		let advanced = 0;
		let reported = 0;
		const controller = new Play("io.github.eborzykh.quizstudio.controller.Play");
		Object.assign(controller, {
			getSessionModel: () => model,
			clearFeedbackTimer: (): void => undefined,
			syncSession: (): void => undefined,
			continueLearning: () => { advanced += 1; },
			showLearningProgressUpdateErrors: () => { reported += 1; return Promise.resolve(); },
			getOwnerComponent: () => ({
				getQuizService: () => ({
					evaluateAnswer: (session: object) => session,
					getQuestionView: () => ({feedback: "correct"}),
					setQuestionCorrect: () => update
				})
			})
		});
		const submission = controller.onEvaluateAnswer();
		return {model, submission, getAdvanced: () => advanced, getReported: () => reported};
	});

	assert.ok(scenarios.every((scenario) => scenario.model.getProperty("/successFeedbackVisible")), "Feedback is immediate");
	window.setTimeout(() => {
		assert.deepEqual(scenarios.map((scenario) => scenario.getAdvanced()), [1, 1], "Both answers advance");
		assert.strictEqual(scenarios[1].getReported(), 1, "The failed update is reported");
		resolveSlowUpdate?.();
		void Promise.all(scenarios.map((scenario) => scenario.submission)).then(() => {
			scenarios.forEach((scenario) => scenario.model.destroy());
			done();
		}, (error: unknown) => {
			assert.ok(false, error instanceof Error ? error.message : "Unexpected test error");
			done();
		});
	}, 2200);
});

QUnit.test("progress text and percentage count answers rather than the current question", function (assert) {
	const done = assert.async();
	const question = (id: string) => ({
		QuestionId: id,
		to_Variant: {results: [{VariantId: "1", Variant: "Answer", Correct: "X"}]}
	});
	const model = new JSONModel({
		questions: [question("1"), question("2"), question("3")],
		currentQuestionIndex: 2,
		answers: {},
		textAnswers: {"1": "answer", "2": " "},
		feedback: {}
	});
	const controller = new Play("io.github.eborzykh.quizstudio.controller.Play");
	Object.assign(controller, {
		getSessionModel: () => model,
		getResourceBundle: () => Promise.resolve({
			getText: (_key: string, values: number[]) => `Answered ${values[0]} of ${values[1]}`
		})
	});

	void (async () => {
		await controller["updateProgress"]();
		assert.strictEqual(model.getProperty("/progressText"), "Answered 1 of 3");
		assert.strictEqual(model.getProperty("/progressPercent"), 33);
		model.setProperty("/textAnswers/1", "");
		await controller["updateProgress"]();
		assert.strictEqual(model.getProperty("/progressText"), "Answered 0 of 3", "Clearing an answer reduces the count");
		assert.strictEqual(model.getProperty("/progressPercent"), 0);
	})().then(() => {
		model.destroy();
		done();
	}, (error: unknown) => {
		model.destroy();
		assert.ok(false, error instanceof Error ? error.message : "Unexpected test error");
		done();
	});
});

QUnit.test("practice wraps to unevaluated questions instead of ending at the last question", function (assert) {
	const model = new JSONModel({
		mode: "learning",
		questions: [{QuestionId: "1"}, {QuestionId: "2"}, {QuestionId: "3"}],
		currentQuestionIndex: 2,
		currentQuestion: {QuestionId: "3", feedback: "incorrect"},
		feedback: {"2": "correct", "3": "incorrect"}
	});
	let shownIndex = -1;
	const controller = new Play("io.github.eborzykh.quizstudio.controller.Play");
	Object.assign(controller, {
		getSessionModel: () => model,
		showQuestion: (index: number) => { shownIndex = index; }
	});

	controller.onContinueAfterIncorrectAnswer();
	assert.strictEqual(shownIndex, 0, "The skipped question is shown");
	model.destroy();
});

QUnit.test("the final incorrect practice answer completes only after Continue", function (assert) {
	const done = assert.async();
	const model = new JSONModel({
		mode: "learning",
		quiz: {TestId: "1234"},
		busy: false,
		questions: [{QuestionId: "1", TestId: "1234"}, {QuestionId: "2", TestId: "1234"}],
		currentQuestionIndex: 0,
		currentQuestion: {QuestionId: "1", TestId: "1234", hasAnswer: true},
		answers: {},
		textAnswers: {},
		feedback: {"2": "correct"}
	});
	const navigations: string[] = [];
	const toasts: string[] = [];
	const originalShow = Object.getOwnPropertyDescriptor(MessageToast, "show");
	MessageToast.show = (message) => { toasts.push(message); };
	const controller = new Play("io.github.eborzykh.quizstudio.controller.Play");
	Object.assign(controller, {
		getSessionModel: () => model,
		getResourceBundle: () => Promise.resolve({getText: () => "Quiz session completed. All questions have been answered."}),
		navTo: (route: string, parameters: {testId: string}) => { navigations.push(`${route}:${parameters.testId}`); },
		updateProgress: () => Promise.resolve(),
		getOwnerComponent: () => ({
			getQuizService: () => ({
				evaluateAnswer: (session: object) => ({...session, feedback: {"1": "incorrect", "2": "correct"}}),
				getQuestionView: () => ({QuestionId: "1", feedback: "incorrect"}),
				setQuestionIncorrect: () => Promise.resolve()
			})
		})
	});

	void (async () => {
		try {
			await controller.onEvaluateAnswer();
			assert.deepEqual(navigations, [], "The user can read the incorrect feedback");
			assert.deepEqual(toasts, []);
			controller.onContinueAfterIncorrectAnswer();
			await Promise.resolve();
			assert.deepEqual(navigations, ["details:1234"], "Returns to the completed quiz's details");
			assert.deepEqual(toasts, ["Quiz session completed. All questions have been answered."]);
		} finally {
			if (originalShow) {
				Object.defineProperty(MessageToast, "show", originalShow);
			}
			model.destroy();
		}
	})().then(done, (error: unknown) => {
		assert.ok(false, error instanceof Error ? error.message : "Unexpected test error");
		done();
	});
});

QUnit.test("the final correct practice answer completes after its feedback delay", function (assert) {
	const done = assert.async();
	const model = new JSONModel({
		mode: "learning",
		quiz: {TestId: "1234"},
		busy: false,
		questions: [{QuestionId: "1", TestId: "1234"}],
		currentQuestionIndex: 0,
		currentQuestion: {QuestionId: "1", TestId: "1234", hasAnswer: true},
		answers: {},
		textAnswers: {},
		feedback: {}
	});
	const navigations: string[] = [];
	const toasts: string[] = [];
	const originalShow = Object.getOwnPropertyDescriptor(MessageToast, "show");
	MessageToast.show = (message) => { toasts.push(message); };
	const controller = new Play("io.github.eborzykh.quizstudio.controller.Play");
	Object.assign(controller, {
		getSessionModel: () => model,
		getResourceBundle: () => Promise.resolve({getText: () => "Quiz session completed. All questions have been answered."}),
		navTo: (route: string, parameters: {testId: string}) => { navigations.push(`${route}:${parameters.testId}`); },
		updateProgress: () => Promise.resolve(),
		getOwnerComponent: () => ({
			getQuizService: () => ({
				evaluateAnswer: (session: object) => ({...session, feedback: {"1": "correct"}}),
				getQuestionView: () => ({QuestionId: "1", feedback: "correct"}),
				setQuestionCorrect: () => Promise.resolve()
			})
		})
	});

	void controller.onEvaluateAnswer().then(() => {
		assert.ok(model.getProperty("/successFeedbackVisible"), "Correct feedback is shown first");
		assert.deepEqual(navigations, [], "Does not navigate immediately");
		window.setTimeout(() => {
			assert.deepEqual(navigations, ["details:1234"], "Returns to details after the delay");
			assert.deepEqual(toasts, ["Quiz session completed. All questions have been answered."]);
			if (originalShow) {
				Object.defineProperty(MessageToast, "show", originalShow);
			}
			model.destroy();
			done();
		}, 2200);
	}, (error: unknown) => {
		if (originalShow) {
			Object.defineProperty(MessageToast, "show", originalShow);
		}
		model.destroy();
		assert.ok(false, error instanceof Error ? error.message : "Unexpected test error");
		done();
	});
});

QUnit.test("exam back leaves the timer running, cancellation continues it, and abandonment discards the session", function (assert) {
		const model = new JSONModel({mode: "exam", quiz: {TestId: "0001"}, timeLimitMinutes: 1});
		const results = new JSONModel({questions: [1]});
		const navigations: string[] = [];
		let opened = 0;
		let closed = 0;
		const controller = new Play("io.github.eborzykh.quizstudio.controller.Play");
		Object.assign(controller, {
			getSessionModel: () => model,
			getOwnerComponent: () => ({getModel: () => results}),
			getView: () => ({setBusy: (): void => undefined}),
			byId: () => ({open: () => { opened += 1; }, close: () => { closed += 1; }}),
			navTo: (route: string) => { navigations.push(route); }
		});
		controller["activeExamTestId"] = "0001";
		controller["startCountdown"](30000);
		const timer = controller["countdownTimer"];
		const deadline = controller["examDeadline"];
		controller.onStopQuiz();
		assert.strictEqual(opened, 1, "The confirmation opens");
		assert.strictEqual(controller["countdownTimer"], timer, "The countdown remains active");
		assert.strictEqual(controller["examDeadline"], deadline, "Opening the dialog does not extend the deadline");
		controller.onCancelAbandonExam();
		assert.strictEqual(closed, 1, "Cancel closes the confirmation");
		assert.strictEqual(controller["countdownTimer"], timer, "Cancel leaves the original countdown active");
		assert.strictEqual(controller["examDeadline"], deadline, "Cancel does not extend the deadline");
		controller.onStopQuiz();
		controller.onConfirmAbandonExam();
		assert.strictEqual(controller["countdownTimer"], undefined, "Abandonment cannot restart the timer");
		assert.strictEqual(model.getProperty("/quiz"), null, "The exam is discarded");
		assert.deepEqual(results.getData(), {}, "Previous results are cleared");
		assert.deepEqual(navigations, ["details"], "Returns to quiz details");
		model.destroy();
		results.destroy();
	});

QUnit.test("exam expiry while abandonment is open closes the dialog and submits automatically", function (assert) {
		const done = assert.async();
		const model = new JSONModel({mode: "exam", quiz: {TestId: "0001"}, timeLimitMinutes: 1});
		const closed: string[] = [];
		const submissions: boolean[] = [];
		const controller = new Play("io.github.eborzykh.quizstudio.controller.Play");
		Object.assign(controller, {
			getSessionModel: () => model,
			byId: (id: string) => ({open: (): void => undefined, close: () => { closed.push(id); }}),
			submitExam: (_session: QuizSession, automatic: boolean) => {
				submissions.push(automatic);
				controller["clearCountdown"]();
				return Promise.resolve();
			}
		});
		controller["activeExamTestId"] = "0001";
		controller["startCountdown"](100);
		controller.onStopQuiz();
		window.setTimeout(() => {
			assert.deepEqual(submissions, [true], "Expiry automatically submits the exam once");
			assert.ok(closed.includes("examAbandonDialog"), "The abandonment dialog is closed");
			assert.strictEqual(controller["countdownTimer"], undefined, "The expired timer is stopped");
			controller["clearCountdown"]();
			model.destroy();
			done();
		}, 1200);
	});

QUnit.test("an action after the deadline triggers automatic submission instead of abandonment or manual submission", function (assert) {
		for (const action of ["cancel", "abandon", "submit", "confirm submit"] as const) {
			const model = new JSONModel({mode: "exam", quiz: {TestId: "0001"}, timeLimitMinutes: 1});
			const submissions: boolean[] = [];
			const navigations: string[] = [];
			const controller = new Play("io.github.eborzykh.quizstudio.controller.Play");
			Object.assign(controller, {
				getSessionModel: () => model,
				byId: () => ({open: (): void => undefined, close: (): void => undefined}),
				navTo: (route: string) => { navigations.push(route); },
				submitExam: (_session: QuizSession, automatic: boolean) => {
					submissions.push(automatic);
					controller["clearCountdown"]();
					return Promise.resolve();
				}
			});
			controller["activeExamTestId"] = "0001";
			controller["startCountdown"](30000);
			controller.onStopQuiz();
			controller["examDeadline"] = Date.now() - 1;
			if (action === "cancel") {
				controller.onCancelAbandonExam();
			} else if (action === "abandon") {
				controller.onConfirmAbandonExam();
			} else if (action === "submit") {
				controller.onSubmitQuiz();
			} else {
				void controller.onConfirmSubmitQuiz();
			}
			assert.deepEqual(submissions, [true], `${action} after expiry submits automatically`);
			assert.deepEqual(navigations, [], `${action} after expiry does not abandon the exam`);
			model.destroy();
		}
	});

QUnit.test("leaving while exam data loads invalidates the load and prevents a stale timer", function (assert) {
		const done = assert.async();
		const args = {testId: "0001", mode: "exam", questionCount: "1", timeLimitMinutes: "1", partIds: "-"};
		const router = new Router([{name: "play", pattern: "play/{testId}/{mode}/{questionCount}/{timeLimitMinutes}/{partIds}"}]);
		const route = router.getRoute("play");
		if (!route) {
			throw new Error("The test route was not created.");
		}
		const event = new UI5Event("patternMatched", route, {arguments: args});
		let resolveQuiz: ((quiz: null) => void) | undefined;
		const quiz = new Promise<null>((resolve) => { resolveQuiz = resolve; });
		const model = new JSONModel({});
		const results = new JSONModel({});
		const navigations: string[] = [];
		const controller = new Play("io.github.eborzykh.quizstudio.controller.Play");
		Object.assign(controller, {
			getSessionModel: () => model,
			getRouter: () => ({
				getHashChanger: () => ({getHash: () => "play"}),
				getURL: () => "play"
			}),
			getView: () => ({setBusy: (): void => undefined}),
			byId: () => ({close: (): void => undefined}),
			navTo: (name: string) => { navigations.push(name); },
			getOwnerComponent: () => ({
				consumePreparedExam: () => true,
				getModel: () => results,
				getQuizService: () => ({getQuiz: () => quiz})
			})
		});
		void (async () => {
			const loading = controller["onRouteMatched"](event);
			controller["playHash"] = `${window.location.hash}-previous`;
			controller["onHashChange"]();
			resolveQuiz?.(null);
			await loading;
			assert.deepEqual(navigations, ["details"], "Leaving navigates to details without a stale error");
			assert.strictEqual(controller["countdownTimer"], undefined, "The abandoned load never starts a timer");
			assert.strictEqual(model.getProperty("/quiz"), null, "The session stays discarded");
		})().then(() => {
			model.destroy();
			results.destroy();
			router.destroy();
			done();
		}, (error: unknown) => {
			model.destroy();
			results.destroy();
			router.destroy();
			assert.ok(false, error instanceof Error ? error.message : "Unexpected test error");
			done();
		});
	});

QUnit.test("an exam URL cannot restart a discarded session", function (assert) {
		const done = assert.async();
		const args = {testId: "0001", mode: "exam", questionCount: "1", timeLimitMinutes: "1", partIds: "-"};
		const router = new Router([{name: "play", pattern: "play/{testId}/{mode}/{questionCount}/{timeLimitMinutes}/{partIds}"}]);
		const route = router.getRoute("play");
		if (!route) {
			throw new Error("The test route was not created.");
		}
		const event = new UI5Event("patternMatched", route, {arguments: args});
		const navigations: string[] = [];
		const controller = new Play("io.github.eborzykh.quizstudio.controller.Play");
		Object.assign(controller, {
			getRouter: () => ({getHashChanger: () => ({getHash: () => "play"}), getURL: () => "play"}),
			getOwnerComponent: () => ({consumePreparedExam: () => false}),
			navTo: (name: string) => { navigations.push(name); }
		});
		void controller["onRouteMatched"](event).then(() => {
			assert.deepEqual(navigations, ["details"], "The old exam URL returns to details");
			assert.strictEqual(controller["countdownTimer"], undefined, "No new timer is started");
			router.destroy();
			done();
		}, (error: unknown) => {
			router.destroy();
			assert.ok(false, error instanceof Error ? error.message : "Unexpected test error");
			done();
		});
	});

QUnit.test("submission waits for updates and shows the specified error before allowing another submission", function (assert) {
		const done = assert.async();
		const model = new JSONModel({busy: false});
		let resolveUpdates: ((failures: {questionId: string; error: Error}[]) => void) | undefined;
		const updates = new Promise<{questionId: string; error: Error}[]>((resolve) => { resolveUpdates = resolve; });
		const actions: string[] = [];
		const originalError = Object.getOwnPropertyDescriptor(MessageBox, "error");
		MessageBox.error = (message) => { actions.push(message); };
		const controller = new Play("io.github.eborzykh.quizstudio.controller.Play");
		Object.assign(controller, {
			getSessionModel: () => model,
			getRouter: () => ({
				stop: () => { actions.push("stop"); },
				initialize: () => { actions.push("initialize"); }
			}),
			updateExamLearningProgress: () => updates,
			finishQuiz: () => { actions.push("results"); },
			getResourceBundle: () => Promise.resolve({getText: () => "Submission failed. Saving session progress could not be completed."})
		});
		void (async () => {
			const session: QuizSession = {
				quiz: {
					TestId: "0001", Description: "Quiz", Upload_By_Name: "User", UploadBy: "USER",
					UploadOn: null, UploadAt: null, Published: "", Part_Count: 0, Question_Count: 0
				},
				questions: [], mode: "exam", timeLimitMinutes: 1,
				answers: {}, textAnswers: {}, feedback: {}, selectedPartIds: []
			};
			const submission = controller["submitExam"](session, false);
			await controller["submitExam"](session, false);
			assert.deepEqual(actions, ["stop"], "Routing is stopped and duplicate submission is ignored");
			resolveUpdates?.([{questionId: "1", error: new Error("Connection failed")}]);
			await submission;
			assert.deepEqual(actions.slice(0, 3), ["stop", "initialize", "results"], "Results wait for all updates");
			assert.ok(actions[3].startsWith("Submission failed. Saving session progress could not be completed."), "Failure is reported");
		})().then(() => {
			if (originalError) {
				Object.defineProperty(MessageBox, "error", originalError);
			}
			model.destroy();
			done();
		}, (error: unknown) => {
			if (originalError) {
				Object.defineProperty(MessageBox, "error", originalError);
			}
			model.destroy();
			assert.ok(false, error instanceof Error ? error.message : "Unexpected test error");
			done();
		});
	});
