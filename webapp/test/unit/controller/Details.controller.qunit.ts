import Details from "io/github/eborzykh/quizstudio/controller/Details.controller";
import type {Quiz, QuizPart, QuizQuestion} from "io/github/eborzykh/quizstudio/service/QuizService";
import CheckBox from "sap/m/CheckBox";
import JSONModel from "sap/ui/model/json/JSONModel";

QUnit.module("Quiz details question pool");

function createFixture(parts: QuizPart[], questions: QuizQuestion[]) {
	const quiz: Quiz = {
		TestId: "1",
		Description: "Quiz",
		Upload_By_Name: "User",
		UploadBy: "USER",
		UploadOn: null,
		UploadAt: null,
		Published: "",
		Part_Count: parts.length,
		Question_Count: questions.length
	};
	const model = new JSONModel({examQuestionCount: 1});
	const navigations: {route: string; partIds: string; questionCount: string}[] = [];
	const controller = new Details("io.github.eborzykh.quizstudio.controller.Details");
	Object.assign(controller, {
		getModel: () => model,
		getOwnerComponent: () => ({
			prepareExam: (): void => undefined,
			getQuizService: () => ({
				getQuiz: () => Promise.resolve(quiz),
				getParts: () => Promise.resolve(parts),
				getQuestions: () => Promise.resolve(questions),
				getCurrentUser: () => Promise.resolve("USER")
			}),
			getUsageService: () => ({getProgressForQuizzes: () => Promise.resolve({"": {}})})
		}),
		byId: () => ({getId: () => "chart", setDOMContent: (): void => undefined, close: (): void => undefined}),
		createProgressDonut: () => document.createElementNS("http://www.w3.org/2000/svg", "svg"),
		navTo: (route: string, parameters: {partIds: string; questionCount: string}) => {
			navigations.push({route, ...parameters});
		}
	});
	return {controller, model, navigations};
}

function createQuestion(id: string, partId: string): QuizQuestion {
	return {
		TestId: "1",
		QuestionId: id,
		Question: id,
		Explanation: "",
		SortQuestion: id,
		PartId: partId,
		to_Variant: {results: []}
	};
}

QUnit.test("defaults all parts to selected and updates the pool when selection changes", function (assert) {
	const done = assert.async();
	const parts = ["A", "B", "C"].map((id) => ({
		TestId: "1", PartId: id, Sort: id, Description: id
	}));
	const fixture = createFixture(parts, [
		createQuestion("1", "A"), createQuestion("2", "A"), createQuestion("3", "B")
	]);
	const {controller, model, navigations} = fixture;
	const checkbox = new CheckBox();
	checkbox.setModel(model, "details");
	checkbox.attachSelect((event) => controller.onPartSelected(event));

	void (async () => {
		await controller["loadQuizDetails"]("1");
		const displayedParts = model.getProperty("/parts") as {selected: boolean}[];
		assert.deepEqual(displayedParts.map((part) => part.selected), [true, true, true]);
		assert.deepEqual(model.getProperty("/selectedPartIds"), ["A", "B", "C"]);
		assert.strictEqual(model.getProperty("/availableQuestionCount"), 3);
		assert.strictEqual(model.getProperty("/examQuestionCount"), 3);
		assert.strictEqual(model.getProperty("/canStart"), true);
		controller.onStartLearningMode();
		await controller.onStartExam();
		assert.deepEqual(navigations.map((item) => item.partIds), ["A,B,C", "A,B,C"]);

		checkbox.bindElement("details>/parts/0");
		checkbox.fireSelect({selected: false});
		assert.deepEqual(model.getProperty("/selectedPartIds"), ["B", "C"]);
		assert.strictEqual(model.getProperty("/availableQuestionCount"), 1);
		assert.strictEqual(model.getProperty("/examQuestionCount"), 1, "Exam count is capped to the selected pool");
		controller.onStartLearningMode();
		await controller.onStartExam();
		assert.deepEqual(navigations.slice(2).map((item) => item.partIds), ["B,C", "B,C"]);

		checkbox.bindElement("details>/parts/1");
		checkbox.fireSelect({selected: false});
		assert.deepEqual(model.getProperty("/selectedPartIds"), ["C"]);
		assert.strictEqual(model.getProperty("/availableQuestionCount"), 0);
		assert.strictEqual(model.getProperty("/canStart"), false, "An empty selected part cannot start");
		controller.onStartLearningMode();
		assert.strictEqual(navigations.length, 4);

		checkbox.bindElement("details>/parts/2");
		checkbox.fireSelect({selected: false});
		assert.deepEqual(model.getProperty("/selectedPartIds"), []);
		assert.strictEqual(model.getProperty("/canStart"), false, "No selected parts cannot start");

		await controller["loadQuizDetails"]("1");
		assert.deepEqual(model.getProperty("/selectedPartIds"), ["A", "B", "C"], "Reload restores the default");
	})().then(() => {
		checkbox.destroy();
		model.destroy();
		done();
	}, (error: unknown) => {
		checkbox.destroy();
		model.destroy();
		assert.ok(false, error instanceof Error ? error.message : "Unexpected test error");
		done();
	});
});

QUnit.test("quizzes without parts use every question and empty pools cannot start", function (assert) {
	const done = assert.async();
	const withoutParts = createFixture([], [createQuestion("1", "0"), createQuestion("2", "0")]);
	const empty = createFixture([{TestId: "1", PartId: "A", Sort: "1", Description: "A"}], []);
	void (async () => {
		await withoutParts.controller["loadQuizDetails"]("1");
		assert.strictEqual(withoutParts.model.getProperty("/hasParts"), false);
		assert.deepEqual(withoutParts.model.getProperty("/selectedPartIds"), []);
		assert.strictEqual(withoutParts.model.getProperty("/availableQuestionCount"), 2);
		assert.strictEqual(withoutParts.model.getProperty("/canStart"), true);
		withoutParts.controller.onStartLearningMode();
		assert.strictEqual(withoutParts.navigations[0].partIds, "-");

		await empty.controller["loadQuizDetails"]("1");
		assert.deepEqual(empty.model.getProperty("/selectedPartIds"), ["A"]);
		assert.strictEqual(empty.model.getProperty("/availableQuestionCount"), 0);
		assert.strictEqual(empty.model.getProperty("/canStart"), false);
	})().then(() => {
		withoutParts.model.destroy();
		empty.model.destroy();
		done();
	}, (error: unknown) => {
		withoutParts.model.destroy();
		empty.model.destroy();
		assert.ok(false, error instanceof Error ? error.message : "Unexpected test error");
		done();
	});
});
