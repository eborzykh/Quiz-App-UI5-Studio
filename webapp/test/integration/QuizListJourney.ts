import opaTest from "sap/ui/test/opaQunit";
import QuizListPage from "./pages/QuizListPage";

const learningPage = new QuizListPage();
const examPage = new QuizListPage();
const abandonedExamPage = new QuizListPage();

opaTest("Should evaluate learning mode actions", function () {
	learningPage.iStartApp();
	learningPage.iShouldSeeWelcomePage();
	learningPage.iShouldSeeWelcomeCards();
	learningPage.iOpenQuizList();
	learningPage.iShouldSeeQuizzes();
	learningPage.iShouldSeeRecentlyPublishedCards();
	learningPage.iOpenPlayableDemoQuiz();
	learningPage.iShouldSeeQuizDetails();
	learningPage.iStartLearningMode();
	learningPage.iShouldSeeQuestion();
	learningPage.iShouldSeeLearningMode();
	learningPage.iAnswerLearningQuestion();
	learningPage.iEvaluateAnswer();
	learningPage.iShouldSeeAnswerFeedback();
	learningPage.iTeardownMyApp();
});

opaTest("Should complete a timed exam", function () {
	examPage.iStartApp();
	examPage.iShouldSeeWelcomePage();
	examPage.iOpenQuizList();
	examPage.iShouldSeeQuizzes();
	examPage.iOpenPlayableDemoQuiz();
	examPage.iShouldSeeQuizDetails();
	examPage.iStartExamMode();
	examPage.iShouldSeeQuestion();
	examPage.iShouldSeeExamMode();
	examPage.iSubmitQuiz();
	examPage.iShouldSeeResults();
	examPage.iTeardownMyApp();
});

opaTest("Should discard an exam when the browser navigates back", function () {
	abandonedExamPage.iStartApp();
	abandonedExamPage.iShouldSeeWelcomePage();
	abandonedExamPage.iOpenQuizList();
	abandonedExamPage.iOpenPlayableDemoQuiz();
	abandonedExamPage.iShouldSeeQuizDetails();
	abandonedExamPage.iStartExamMode();
	abandonedExamPage.iShouldSeeExamMode();
	abandonedExamPage.iUseBrowserBack();
	abandonedExamPage.iShouldSeeDiscardedExam();
	abandonedExamPage.iTeardownMyApp();
});
