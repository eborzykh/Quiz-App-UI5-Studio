import JSONModel from "sap/ui/model/json/JSONModel";
import {getQuizListFiltersAndSorter} from "io/github/eborzykh/quizstudio/model/quizListFilters";

QUnit.module("Quiz list filters");

QUnit.test("filters and sorts the list without changing quiz availability", function (assert) {
	const model = new JSONModel({
		quizzes: [
			{Description: "Beta", Published: "X", UploadBy: "OTHER", UploadOn: "2025-01-01", attendeeCount: 5, lastAttendedOn: "2026-01-01", completionPercent: 40},
			{Description: "Alpha", Published: "", UploadBy: "DEVELOPER", UploadOn: "2026-01-01", completionPercent: 90},
			{Description: "Alpine", Published: "X", UploadBy: "DEVELOPER", UploadOn: "2024-01-01", attendeeCount: 3, lastAttendedOn: "2026-01-02", completionPercent: 60}
		]
	});
	const binding = model.bindList("/quizzes");
	const descriptions = (query: string, publisher: string, sort: string): string[] => {
		const {filters, sorter} = getQuizListFiltersAndSorter(query, publisher, sort);
		binding.filter(filters);
		binding.sort(sorter);
		return binding.getContexts(0, 10).map((context) => String(context.getProperty("Description")));
	};

	assert.deepEqual(descriptions("", "all", "recent"), ["Alpha", "Beta", "Alpine"]);
	assert.deepEqual(descriptions(" Al ", "all", "name"), ["Alpha", "Alpine"]);
	assert.deepEqual(descriptions("", "OTHER", "name"), ["Beta"]);
	assert.deepEqual(descriptions("Al", "DEVELOPER", "name"), ["Alpha", "Alpine"]);
	assert.deepEqual(descriptions("Beta", "DEVELOPER", "name"), []);
	assert.deepEqual(descriptions("", "all", "played"), ["Beta", "Alpine", "Alpha"]);
	assert.deepEqual(descriptions("", "all", "attended"), ["Alpine", "Beta", "Alpha"]);
	assert.deepEqual(descriptions("", "all", "progressed"), ["Alpha", "Alpine", "Beta"]);
	binding.destroy();
	model.destroy();
});
