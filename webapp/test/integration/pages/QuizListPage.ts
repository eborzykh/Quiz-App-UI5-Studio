import Opa5 from "sap/ui/test/Opa5";
import type GridContainer from "sap/f/GridContainer";
import type VBox from "sap/m/VBox";
import type HBox from "sap/m/HBox";
import type Text from "sap/m/Text";
import type Element from "sap/ui/core/Element";
import type Title from "sap/m/Title";
import type ObjectStatus from "sap/m/ObjectStatus";
import type Button from "sap/m/Button";
import type Page from "sap/m/Page";
import type Dialog from "sap/m/Dialog";
import type StepInput from "sap/m/StepInput";
import type RadioButtonGroup from "sap/m/RadioButtonGroup";
import type List from "sap/m/List";
import type CustomListItem from "sap/m/CustomListItem";
import type Input from "sap/m/Input";
import type MessageStrip from "sap/m/MessageStrip";
import type JSONModel from "sap/ui/model/json/JSONModel";
import Press from "sap/ui/test/actions/Press";
import EnterText from "sap/ui/test/actions/EnterText";
import type {QuizResult} from "../../../service/QuizService";

const mainView = "io.github.eborzykh.quizstudio.view.Main";
const welcomeView = "io.github.eborzykh.quizstudio.view.Welcome";
const detailsView = "io.github.eborzykh.quizstudio.view.Details";
const playView = "io.github.eborzykh.quizstudio.view.Play";
const resultsView = "io.github.eborzykh.quizstudio.view.Results";

export default class QuizListPage extends Opa5 {
	iStartApp(): void {
		if (new URLSearchParams(window.location.search).get("mode") !== "demo") {
			throw new Error("The integration journeys must run in demo mode.");
		}
		this.iStartMyUIComponent({
			componentConfig: {
				name: "io.github.eborzykh.quizstudio"
			}
		});
	}

	iShouldSeeWelcomePage(): void {
		this.waitFor({
			id: "welcomeHeading",
			viewName: welcomeView,
			check: (control: Element) => (control as Title).getText().length > 0,
			errorMessage: "The Welcome Page did not open"
		});
	}

	iShouldSeeWelcomeCards(): void {
		this.waitFor({
			id: "welcomeHeading",
			viewName: welcomeView,
			check: (control: Element) => !control.getModel("welcome")?.getProperty("/busy"),
			success: (control: Element) => {
				const page = control.getDomRef()?.closest(".sapMPage");
				for (const selector of [".welcomeActionCard", ".welcomeContinueCard", ".welcomeRecommendedCard"]) {
					const cards = Array.from(page?.querySelectorAll<HTMLElement>(selector) ?? []);
					const widths = cards.map((card) => card.getBoundingClientRect().width);
					if (selector === ".welcomeActionCard") {
						Opa5.assert.strictEqual(cards.length, 3, "The three welcome actions are displayed");
					}
					if (cards.length === 0) {
						continue;
					}
					Opa5.assert.ok(
						widths.every((width) => width > 0 && Math.abs(width - widths[0]) < 1),
						`${selector} cards have equal widths`
					);
					Opa5.assert.ok(
						cards.every((card) => {
							const content = card.querySelector(".sapFCardContent")?.getBoundingClientRect();
							const button = card.querySelector("button")?.getBoundingClientRect();
							return Boolean(content && button && button.top >= content.top && button.bottom <= content.bottom);
						}),
						`${selector} actions are not clipped`
					);
				}
				const achievements = Array.from(page?.querySelectorAll(".welcomeAchievementCard .sapMLIB") ?? []);
				Opa5.assert.ok(
					achievements.length === 3 && achievements.every((item) =>
						Boolean(item.querySelector(".sapUiIcon")?.getAttribute("data-sap-ui-icon-content"))
					),
					"Achievement icons are rendered"
				);
			},
			errorMessage: "Welcome page data did not finish loading"
		});
	}

	iOpenQuizList(): void {
		this.waitFor({
			controlType: "sap.m.Button",
			viewName: welcomeView,
			check: (controls: Element[]) => controls.some((control) =>
				control.getBindingPath("text") === "browseQuizzesAction" && Boolean(control.getDomRef())
			),
			success: (controls: Element[]) => {
				const button = controls.find((control) => control.getBindingPath("text") === "browseQuizzesAction") as Button;
				new Press().executeOn(button);
			},
			errorMessage: "Could not open the Quiz List from the Welcome Page"
		});
	}

	iShouldSeeQuizzes(): void {
		this.waitFor({
			id: "quizList",
			viewName: mainView,
			check: (control: Element) => {
				const grid = control as GridContainer;
				const item = grid.getItems()[0] as VBox | undefined;
				if (grid.getModel("list")?.getProperty("/busy") || !item?.getDomRef()) {
					return false;
				}
				const card = item.getDomRef();
				return item.getVisible() &&
					Boolean(card.querySelector(".quizSpecCardTitle")?.textContent?.trim()) &&
					Boolean(card.querySelector(".quizSpecCardStatus")?.textContent?.trim()) &&
					Boolean(card.querySelector(".quizSpecCardProgressText")?.textContent?.trim()) &&
					card.querySelectorAll(".quizSpecCardDetail .quizSpecCardValue").length === 3 &&
					Array.from(card.querySelectorAll(".quizSpecCardDetail .quizSpecCardValue"))
						.every((value) => Boolean(value.textContent?.trim())) &&
					Boolean(card.querySelector(".quizSpecCardAction"));
			},
			success: () => {
				Opa5.assert.ok(true, "The list shows quizzes available to the current user with required details");
			},
			errorMessage: "The list is empty or is missing required quiz information"
		});
	}

	iShouldSeeRecentlyPublishedCards(): void {
		this.waitFor({
			id: "quizList",
			viewName: mainView,
			check: (control: Element) => {
				const grid = control as GridContainer;
				return !grid.getModel("list")?.getProperty("/busy") &&
					grid.getItems().length > 0 &&
					grid.getItems().every((item) => Boolean(item.getDomRef()));
			},
			success: (control: Element) => {
				const items = (control as GridContainer).getItems();
				const dates = items.map((item) => {
					const date = item.getBindingContext("list")?.getProperty("UploadOn") as Date | string | null;
					return date == null ? NaN : new Date(date).getTime();
				});
				Opa5.assert.ok(
					dates.every((date, index) => Number.isFinite(date) && (index === 0 || dates[index - 1] >= date)),
					"Quizzes are sorted by upload date on initial load"
				);
				const heights = items.map((item) => item.getDomRef()?.getBoundingClientRect().height ?? 0);
				Opa5.assert.ok(
					heights.every((height) => height > 0 && Math.abs(height - heights[0]) < 1),
					"Quiz cards have equal heights"
				);
			},
			errorMessage: "The quiz cards did not finish loading"
		});
	}

	iOpenPlayableDemoQuiz(): void {
		this.waitFor({
			id: "quizList",
			viewName: mainView,
			check: (control: Element) => {
				const item = (control as GridContainer).getItems().find((card) =>
					card.getBindingContext("list")?.getProperty("TestId") === "0001"
				) as VBox | undefined;
				const button = item?.getItems().find((child) => child.isA("sap.m.Button")) as Button | undefined;
				return Boolean(button?.getEnabled() && button.getDomRef());
			},
			success: (control: Element) => {
				const item = (control as GridContainer).getItems().find((card) =>
					card.getBindingContext("list")?.getProperty("TestId") === "0001"
				) as VBox;
				const button = item.getItems().find((child) => child.isA("sap.m.Button")) as Button;
				new Press().executeOn(button);
			},
			errorMessage: "The demo fixture must contain playable quiz 0001 without parts"
		});
	}

	iShouldSeeQuizDetails(): void {
		this.waitFor({
			id: "quizDetailsHeader",
			viewName: detailsView,
			check: (control: Element) => Boolean((control as Title).getText()),
			errorMessage: "Quiz Details does not show the quiz name"
		});

		this.waitFor({
			id: "quizAboutList",
			viewName: detailsView,
			check: (control: Element) => {
				const row = control as HBox;
				const items = row.getItems() as Text[];
				return Boolean(row.getModel("details")?.getProperty("/quiz")) &&
					items.length === 3 && items.every((item) => item.getText().length > 0);
			},
			success: () => {
				Opa5.assert.ok(true, "Quiz details show uploader and upload date/time");
			},
			errorMessage: "Quiz details are missing required About information"
		});

		this.waitFor({
			id: "startLearningButton",
			viewName: detailsView,
			check: (control: Element) => (control as Button).getVisible(),
			errorMessage: "The learning mode action is missing"
		});

		this.waitFor({
			id: "startExamButton",
			viewName: detailsView,
			check: (control: Element) => (control as Button).getVisible(),
			errorMessage: "The exam mode action is missing"
		});
	}

	iStartLearningMode(): void {
		this.waitFor({
			id: "startLearningButton",
			viewName: detailsView,
			actions: new Press(),
			errorMessage: "Could not start the quiz in learning mode"
		});
	}

	iStartExamMode(): void {
		this.waitFor({
			id: "startExamButton",
			viewName: detailsView,
			actions: new Press(),
			errorMessage: "Could not open exam settings"
		});
		this.waitFor({
			id: "examSettingsDialog",
			viewName: detailsView,
			check: (control: Element) => (control as Dialog).isOpen(),
			errorMessage: "Exam settings were not displayed"
		});
		this.waitFor({
			id: "examQuestionCountInput",
			viewName: detailsView,
			check: (control: Element) => (control as StepInput).getValue() > 0,
			errorMessage: "The exam question count is not configured"
		});
		this.waitFor({
			id: "examTimeLimitInput",
			viewName: detailsView,
			check: (control: Element) => (control as StepInput).getValue() > 0,
			errorMessage: "The exam time limit is not configured"
		});
		this.waitFor({
			id: "examStartButton",
			viewName: detailsView,
			actions: new Press(),
			errorMessage: "Could not start the timed exam"
		});
	}

	iShouldSeeQuestion(): void {
		this.waitFor({
			id: "questionText",
			viewName: playView,
			check: (control: Element) => (control as Text).getText().length > 0,
			errorMessage: "No question was loaded for the selected quiz"
		});
	}

	iShouldSeeLearningMode(): void {
		this.waitFor({
			id: "evaluateAnswerButton",
			viewName: playView,
			check: (control: Element) => (control as Button).getVisible(),
			errorMessage: "Learning mode does not offer answer evaluation"
		});
	}

	iShouldSeeExamMode(): void {
		this.waitFor({
			id: "timerStatus",
			viewName: playView,
			check: (control: Element) =>
				(control as ObjectStatus).getVisible() && (control as ObjectStatus).getText().length > 0,
			errorMessage: "Exam mode does not show a countdown"
		});
		this.waitFor({
			id: "submitQuizButton",
			viewName: playView,
			check: (control: Element) => (control as Button).getVisible(),
			errorMessage: "Exam mode does not offer quiz submission"
		});
	}

	iUseBrowserBack(): void {
		this.waitFor({
			id: "timerStatus",
			viewName: playView,
			success: () => { window.history.back(); },
			errorMessage: "Could not navigate back from the exam"
		});
	}

	iShouldSeeDiscardedExam(): void {
		this.waitFor({
			id: "quizDetailsHeader",
			viewName: detailsView,
			check: (control: Element) => Boolean((control as Title).getText()) &&
				control.getModel("session")?.getProperty("/quiz") === null,
			success: () => {
				Opa5.assert.ok(true, "Browser Back discards the exam and returns to Quiz Details");
			},
			errorMessage: "The exam was not discarded after navigating back"
		});
	}

	iEvaluateAnswer(): void {
		this.waitFor({
			id: "evaluateAnswerButton",
			viewName: playView,
			actions: new Press(),
			errorMessage: "Could not evaluate the learning-mode answer"
		});
	}

	iAnswerLearningQuestion(): void {
		this.waitFor({
			id: "questionText",
			viewName: playView,
			check: (control: Element) => {
				const type = control.getModel("session")?.getProperty("/currentQuestion/answerType") as string;
				const column = control.getParent() as VBox;
				const controlType = type === "singleChoice" ? "sap.m.RadioButtonGroup" :
					type === "multipleChoice" ? "sap.m.List" : type === "text" ? "sap.m.Input" : "";
				return Boolean(column.getItems().find((item) => item.isA(controlType))?.getDomRef());
			},
			success: (control: Element) => {
				const column = control.getParent() as VBox;
				const type = control.getModel("session")?.getProperty("/currentQuestion/answerType") as string;
				if (type === "singleChoice") {
					const group = column.getItems().find((item) => item.isA("sap.m.RadioButtonGroup")) as RadioButtonGroup;
					new Press().executeOn(group.getButtons()[0]);
				} else if (type === "multipleChoice") {
					const list = column.getItems().find((item) => item.isA("sap.m.List")) as List;
					const item = list.getItems()[0] as CustomListItem;
					new Press().executeOn(item.getContent()[0]);
				} else {
					const input = column.getItems().find((item) => item.isA("sap.m.Input")) as Input;
					new EnterText({text: "Integration test answer"}).executeOn(input);
				}
			},
			errorMessage: "The learning question has no supported answer control"
		});
	}

	iShouldSeeAnswerFeedback(): void {
		this.waitFor({
			id: "questionText",
			viewName: playView,
			check: (control: Element) => {
				const model = control.getModel("session");
				const feedbackId = model?.getProperty("/currentQuestion/feedback") === "incorrect"
					? "--incorrectAnswerFeedback"
					: model?.getProperty("/successFeedbackVisible") === true ? "--answerFeedback" : "";
				const column = control.getParent() as VBox;
				const feedback = column.getItems().find((item) => item.getId().endsWith(feedbackId)) as MessageStrip | undefined;
				return Boolean(feedbackId && feedback?.getVisible() && feedback.getDomRef()?.textContent?.trim());
			},
			success: () => Opa5.assert.ok(true, "Evaluating an answer shows feedback"),
			errorMessage: "The learning answer did not show feedback"
		});
	}

	iSubmitQuiz(): void {
		this.waitFor({
			id: "submitQuizButton",
			viewName: playView,
			actions: new Press(),
			errorMessage: "Could not submit the quiz"
		});
		this.waitFor({
			id: "examSubmitDialog",
			viewName: playView,
			check: (control: Element) => (control as Dialog).isOpen(),
			errorMessage: "Exam submission confirmation was not displayed"
		});
		this.waitFor({
			id: "examSubmitConfirmButton",
			viewName: playView,
			actions: new Press(),
			errorMessage: "Could not confirm quiz submission"
		});
	}

	iShouldSeeResults(): void {
		this.waitFor({
			id: "resultsPage",
			viewName: resultsView,
			check: (control: Element) => (control as Page).getTitle() === "Quiz Results",
			errorMessage: "The Results page title is missing"
		});

		this.waitFor({
			id: "resultsOutcome",
			viewName: resultsView,
			check: (control: Element) => {
				const result = (control.getModel("results") as JSONModel | undefined)?.getData() as QuizResult | undefined;
				const page = control.getDomRef()?.closest(".sapMPage");
				const scoreNumbers = Array.from(page?.querySelectorAll(".quizResultsSupportingScore .sapMObjectNumberText") ?? []);
				const counts = Array.from(page?.querySelectorAll(".quizResultsStatistics .sapMObjectNumberText") ?? []);
				return Boolean(result && page &&
					result.totalCount > 0 &&
					result.correctCount === 0 &&
					result.incorrectCount === 0 &&
					result.unansweredCount === result.totalCount &&
					result.scorePercent === 0 &&
					page.querySelector(".quizResultsQuizTitle")?.textContent?.includes(result.quiz.Description) &&
					page.querySelector(".quizResultsSupportingScore")?.textContent?.includes(`0 / ${result.totalCount}`) &&
					scoreNumbers[0]?.textContent?.trim() === "0" &&
					scoreNumbers[1]?.textContent?.trim() === String(result.passingScore) &&
					counts.map((count) => count.textContent?.trim()).join(",") ===
						`0,0,${result.totalCount},${result.totalCount}` &&
					(control as ObjectStatus).getText() &&
					String((control as ObjectStatus).getState()) === (result.passed ? "Success" : "Error"));
			},
			success: () => {
				Opa5.assert.ok(true, "The unanswered exam shows the quiz, score, outcome and question counts");
			},
			errorMessage: "Quiz results are missing the score, percentage, or question counts"
		});

		this.waitFor({
			controlType: "sap.m.ObjectStatus",
			viewName: resultsView,
			check: (controls: Element[]) =>
				controls.some((control) => control.getDomRef()?.closest(".quizResultQuestion") &&
					String((control as ObjectStatus).getState()) === "Warning"),
			success: () => {
				Opa5.assert.ok(true, "Unanswered questions are distinguished");
			},
			errorMessage: "Unanswered questions are not distinguished"
		});

	}
}
