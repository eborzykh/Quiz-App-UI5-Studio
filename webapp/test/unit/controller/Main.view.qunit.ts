import Text from "sap/m/Text";
import Controller from "sap/ui/core/mvc/Controller";
import XMLView from "sap/ui/core/mvc/XMLView";
import JSONModel from "sap/ui/model/json/JSONModel";
import ResourceModel from "sap/ui/model/resource/ResourceModel";

QUnit.module("Quiz library empty state");

QUnit.test("uses the mode-specific message only for an empty library", function (assert) {
	const done = assert.async();
	void (async () => {
		const view = await XMLView.create({
			viewName: "io.github.eborzykh.quizstudio.view.Main",
			controller: new Controller("quizLibraryEmptyState")
		});
		const runtime = new JSONModel({isDemoMode: false});
		const list = new JSONModel({quizzes: [], publisherOptions: [], busy: false});
		const i18n = new ResourceModel({bundleName: "io.github.eborzykh.quizstudio.i18n.i18n"});
		try {
			view.setModel(runtime, "runtime");
			view.setModel(list, "list");
			view.setModel(i18n, "i18n");
			const message = view.byId("noQuizzesMessage");
			if (!(message instanceof Text)) {
				throw new Error("The quiz library empty-state text is unavailable.");
			}

			assert.strictEqual(message.getVisible(), true, "the message is visible for an empty library");
			assert.strictEqual(message.getText(), "No quizzes available. Be the first to create one!");
			runtime.setProperty("/isDemoMode", true);
			assert.strictEqual(message.getText(), "No quizzes available in demo mode.");
			list.setProperty("/quizzes", [{Description: "Quiz"}]);
			assert.strictEqual(message.getVisible(), false, "the demo message is hidden when quizzes are available");
			runtime.setProperty("/isDemoMode", false);
			assert.strictEqual(message.getVisible(), false, "the live message is hidden when quizzes are available");
			list.setProperty("/quizzes", []);
			assert.strictEqual(message.getVisible(), true);
			assert.strictEqual(message.getText(), "No quizzes available. Be the first to create one!");
		} finally {
			view.destroy();
			runtime.destroy();
			list.destroy();
			i18n.destroy();
		}
	})().then(done, (error: unknown) => {
		assert.ok(false, error instanceof Error ? error.message : "The empty-state test failed.");
		done();
	});
});
