import QuizCreationController from "./QuizCreationController";
import JSONModel from "sap/ui/model/json/JSONModel";
import type {SegmentedButton$SelectionChangeEvent} from "sap/m/SegmentedButton";
import type {Button$PressEvent} from "sap/m/Button";
import {type Quiz} from "../service/QuizService";
import {getErrorMessage} from "../service/QuizService";
import type {WelcomePageData} from "../service/UsageService";
import {
	formatContinueLearningQuizzes,
	formatRecommendedQuizzes
} from "../model/welcomePresentation";

/**
 * @namespace io.github.eborzykh.quizstudio.controller
 */
export default class Welcome extends QuizCreationController {
	private hasLoadedData = false;
	private scrollFadeCleanups: Array<() => void> = [];

	public onInit(): void {
		this.setModel(
			new JSONModel({
				busy: true,
				error: "",
				progressSummary: {mastered: 0, completed: 0, needsPractice: 0},
				achievements: {completedQuiz: false, masteredQuiz: false, publishedQuiz: false},
				achievementsAvailable: false,
				recommendedCategory: "trending",
				recommendedQuizzes: [],
				continueLearning: [],
				notCompletedQuizzes: [],
				trendingQuizzes: [],
				recentlyAddedQuizzes: [],
				bestPlayers: []
			}),
			"welcome"
		);
		this.initializeQuizCreationModels();
		this.getRouter().getRoute("welcome")?.attachPatternMatched(() => {
			if (this.hasLoadedData) {
				void this.loadWelcomeData();
			}
		});
		void this.loadWelcomeData();
	}

	public onAfterRendering(): void {
		this.initializeScrollFades();
	}

	public onExit(): void {
		this.clearScrollFadeListeners();
	}

	public onOpenQuizList(): void {
		this.navTo("main");
	}

	public onRecommendedCategoryChange(event: SegmentedButton$SelectionChangeEvent): void {
		const model = this.getModel("welcome") as JSONModel;
		const category = event.getSource().getSelectedKey();
		model.setProperty("/recommendedCategory", category);
		model.setProperty(
			"/recommendedQuizzes",
			category === "recent"
				? model.getProperty("/recentlyAddedQuizzes")
				: model.getProperty("/trendingQuizzes")
		);
		window.setTimeout(() => {
			this.updateScrollFade("recommendedQuizzesScroll", "welcomeRecommendedViewport");
		}, 0);
	}

	public onOpenQuiz(event: Button$PressEvent): void {
		const quiz = event.getSource().getBindingContext("welcome")?.getObject() as Quiz | undefined;
		if (quiz) {
			this.navTo("details", {testId: quiz.TestId});
		} else {
			void this.showQuizNavigationError();
		}
	}

	private async loadWelcomeData(): Promise<void> {
		const model = this.getModel("welcome") as JSONModel;
		model.setProperty("/busy", true);
		model.setProperty("/error", "");
		model.setProperty("/achievementsAvailable", false);
		model.setProperty("/recommendedCategory", "trending");

		try {
			const quizzes = await this.getOwnerComponent().getQuizService().getQuizzes();
			const data: WelcomePageData = await this.getOwnerComponent()
				.getUsageService()
				.getWelcomePageData(quizzes);
			const bundle = await this.getResourceBundle();
			model.setProperty("/progressSummary", data.progressSummary);
			model.setProperty("/achievements", data.achievements);
			model.setProperty("/achievementsAvailable", true);
			const notCompletedQuizzes = formatContinueLearningQuizzes(
				data.continueLearning,
				(key, args) => bundle.getText(key, args)
			);
			model.setProperty("/notCompletedQuizzes", notCompletedQuizzes);
			model.setProperty("/continueLearning", notCompletedQuizzes);
			const trendingQuizzes = formatRecommendedQuizzes(data.trendingQuizzes);
			const recentlyAddedQuizzes = formatRecommendedQuizzes(data.recentlyAddedQuizzes);
			model.setProperty("/trendingQuizzes", trendingQuizzes);
			model.setProperty("/recentlyAddedQuizzes", recentlyAddedQuizzes);
			model.setProperty("/recommendedQuizzes", trendingQuizzes);
			model.setProperty("/bestPlayers", data.bestPlayers);
		} catch (error) {
			const component = this.getOwnerComponent();
			if (component.isDemoMode()) {
				component.setStartupError(getErrorMessage(error));
			}
			this.navTo("noBackend", {}, true);
		} finally {
			model.setProperty("/busy", false);
			this.hasLoadedData = true;
			window.setTimeout(() => this.initializeScrollFades(), 0);
		}
	}

	private async showQuizNavigationError(): Promise<void> {
		const bundle = await this.getResourceBundle();
		(this.getModel("welcome") as JSONModel).setProperty("/error", bundle.getText("quizNotFound"));
	}

	private attachScrollFade(scrollId: string, viewportClass: string): void {
		const scrollElement = this.byId(scrollId)?.getDomRef() as HTMLElement | null;
		if (!scrollElement) {
			return;
		}

		const update = (): void => {
			this.updateScrollFade(scrollId, viewportClass);
		};
		scrollElement.addEventListener("scroll", update, {passive: true});
		this.scrollFadeCleanups.push(() => scrollElement.removeEventListener("scroll", update));
		update();
	}

	private initializeScrollFades(): void {
		this.clearScrollFadeListeners();
		this.attachScrollFade("continueLearningScroll", "welcomeContinueViewport");
		this.attachScrollFade("recommendedQuizzesScroll", "welcomeRecommendedViewport");
	}

	private updateScrollFade(scrollId: string, viewportClass: string): void {
		const scrollElement = this.byId(scrollId)?.getDomRef() as HTMLElement | null;
		const viewport = scrollElement?.closest(`.${viewportClass}`);
		if (!scrollElement || !viewport) {
			return;
		}

		viewport.classList.toggle("has-left-overflow", scrollElement.scrollLeft > 1);
		viewport.classList.toggle(
			"has-right-overflow",
			scrollElement.scrollLeft + scrollElement.clientWidth < scrollElement.scrollWidth - 1
		);
	}

	private clearScrollFadeListeners(): void {
		this.scrollFadeCleanups.forEach((cleanup) => cleanup());
		this.scrollFadeCleanups = [];
	}
}
