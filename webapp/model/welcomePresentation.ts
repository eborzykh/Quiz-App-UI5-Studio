import type {Quiz} from "../service/QuizService";
import type {WelcomePageData, WelcomeQuiz} from "../service/UsageService";

export function getDaysSinceUpload(value: Date | string | null): number {
	if (!value) {
		return 0;
	}

	const uploadDate = typeof value === "string" ? new Date(`${value.slice(0, 10)}T00:00:00`) : value;
	if (Number.isNaN(uploadDate.getTime())) {
		return 0;
	}

	const today = new Date();
	const todayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
	const uploadDay = new Date(uploadDate.getFullYear(), uploadDate.getMonth(), uploadDate.getDate());
	return Math.max(0, Math.floor((todayDate.getTime() - uploadDay.getTime()) / 86_400_000));
}

export function formatContinueLearningQuizzes(
	quizzes: WelcomePageData["continueLearning"],
	formatText: (key: string, args: (number | string)[]) => string
): WelcomeQuiz[] {
	return quizzes.map((quiz) => ({
		...quiz,
		completionLabel: formatText("completionPercent", [quiz.completionPercent]),
		completedLabel: formatText("completedQuestions", [
			quiz.completedQuestions ?? 0,
			quiz.Question_Count
		]),
		masteredLabel: formatText("masteredQuestions", [
			quiz.masteredQuestions ?? 0,
			quiz.Question_Count
		])
	}));
}

export function formatRecommendedQuizzes(quizzes: Quiz[]): (Quiz & {daysSinceUpload: number})[] {
	return quizzes.map((quiz) => ({
		...quiz,
		daysSinceUpload: getDaysSinceUpload(quiz.UploadOn)
	}));
}
