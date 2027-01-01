import QuizCreationController from "./QuizCreationController";
import JSONModel from "sap/ui/model/json/JSONModel";
import GridContainer from "sap/f/GridContainer";
import MessageBox from "sap/m/MessageBox";
import type Event from "sap/ui/base/Event";
import type Element from "sap/ui/core/Element";
import type {SearchField$LiveChangeEvent} from "sap/m/SearchField";
import ListBinding from "sap/ui/model/ListBinding";
import type {Select$ChangeEvent} from "sap/m/Select";
import {getErrorMessage, type Quiz} from "../service/QuizService";
import {getQuizListFiltersAndSorter} from "../model/quizListFilters";
import {buildPublisherOptions, buildQuizListViewModels} from "../model/quizListPresentation";

/**
 * @namespace io.github.eborzykh.quizstudio.controller
 */
export default class Main extends QuizCreationController {
	private hasLoadedQuizzes = false;

	public onInit(): void {
		this.setModel(
			new JSONModel({
				quizzes: [],
				busy: true,
				searchQuery: "",
				uploadedByFilter: "all",
				publisherOptions: [],
				sortKey: "recent"
			}),
			"list"
		);
		this.initializeQuizCreationModels();
		this.getRouter().getRoute("main")?.attachPatternMatched(() => {
			if (this.hasLoadedQuizzes) {
				void this.loadQuizzes();
			}
		});
		void this.loadQuizzes();
	}

	public onSearch(event: SearchField$LiveChangeEvent): void {
		const query = event.getParameter("newValue").trim();
		(this.getModel("list") as JSONModel).setProperty("/searchQuery", query);
		this.applyQuizFiltersAndSort();
	}

	public onBackToWelcome(): void {
		this.navTo("welcome", {}, true);
	}

	public onPublisherFilterChanged(event: Select$ChangeEvent): void {
		(this.getModel("list") as JSONModel).setProperty("/uploadedByFilter", event.getParameter("selectedItem")?.getKey() ?? "all");
		this.applyQuizFiltersAndSort();
	}

	public onQuizSortChanged(event: Select$ChangeEvent): void {
		(this.getModel("list") as JSONModel).setProperty("/sortKey", event.getParameter("selectedItem")?.getKey() ?? "recent");
		this.applyQuizFiltersAndSort();
	}

	private applyQuizFiltersAndSort(): void {
		const model = this.getModel("list") as JSONModel;
		const grid = this.byId("quizList") as GridContainer;
		const binding = grid.getBinding("items") as ListBinding | undefined;
		if (!binding) {
			return;
		}

		const {filters, sorter} = getQuizListFiltersAndSorter(
			String(model.getProperty("/searchQuery") ?? ""),
			String(model.getProperty("/uploadedByFilter") ?? "all"),
			String(model.getProperty("/sortKey") ?? "recent")
		);
		binding.filter(filters);
		binding.sort(sorter);
	}

	public onOpenQuizCard(event: Event): void {
		const source = event.getSource<Element>();
		const context = source.getBindingContext("list") ?? source.getParent()?.getBindingContext("list");
		const quiz = context?.getObject() as Quiz | undefined;

		if (quiz) {
			this.navTo("details", {testId: quiz.TestId});
		}
	}

	private async loadQuizzes(): Promise<void> {
		const model = this.getModel("list") as JSONModel;
		model.setProperty("/busy", true);

		try {
			const quizService = this.getOwnerComponent().getQuizService();
			const quizzes = await quizService.getQuizzes();
			const currentUser = await quizService.getCurrentUser();
			const progressByQuiz = await this.getOwnerComponent()
				.getUsageService()
				.getProgressForQuizzes(quizzes);
			const bundle = await this.getResourceBundle();
			model.setProperty(
				"/publisherOptions",
				buildPublisherOptions(
					quizzes,
					bundle.getText("allQuizzes"),
					currentUser,
					bundle.getText("myQuizzes")
				)
			);
			model.setProperty(
				"/quizzes",
				buildQuizListViewModels(
					quizzes,
					progressByQuiz,
					(percent) => bundle.getText("completionPercent", [percent])
				)
			);
			this.applyQuizFiltersAndSort();
		} catch (error) {
			const bundle = await this.getResourceBundle();
			const details = getErrorMessage(error);
			MessageBox.error(
				details ? `${bundle.getText("serviceError")}\n\n${details}` : bundle.getText("serviceError")
			);
		} finally {
			model.setProperty("/busy", false);
			this.hasLoadedQuizzes = true;
		}
	}
}
