import {mkdir} from "node:fs/promises";
import {chromium} from "playwright";

const baseUrl = "http://localhost:8086/index.html?mode=demo";
const outputDir = "docs/screenshots";
const viewport = {width: 1536, height: 1024};

await mkdir(outputDir, {recursive: true});

const browser = await chromium.launch({headless: true});
const page = await browser.newPage({viewport});

async function goto(hash = "", readyText, readySelector) {
	await page.goto(`${baseUrl}${hash}`, {waitUntil: "domcontentloaded"});
	if (readyText) {
		await page.getByText(readyText, {exact: true}).first().waitFor({state: "visible", timeout: 30000});
	}
	if (readySelector) {
		await page.locator(readySelector).first().waitFor({state: "visible", timeout: 30000});
	}
	await page.waitForTimeout(500);
}

async function capture(name) {
	await page.screenshot({
		path: `${outputDir}/${name}.png`,
		fullPage: true
	});
}

async function captureScrollablePage(name, scrollSelector) {
	const scrollArea = page.locator(scrollSelector).first();
	const scrollMetrics = await scrollArea.evaluate((element) => {
		const rect = element.getBoundingClientRect();
		return {
			scrollHeight: element.scrollHeight,
			top: rect.top
		};
	});
	const expandedHeight = Math.ceil(scrollMetrics.top + scrollMetrics.scrollHeight);
	await page.setViewportSize({
		width: viewport.width,
		height: Math.max(viewport.height, expandedHeight)
	});
	await page.waitForTimeout(300);
	await capture(name);
	await page.setViewportSize(viewport);
	await page.waitForTimeout(300);
}

async function closeVisibleDialog() {
	const cancel = page.getByRole("button", {name: "Cancel"});
	if (await cancel.isVisible().catch(() => false)) {
		await cancel.click();
		await page.waitForTimeout(300);
	}
}

try {
	await goto("", "Test your knowledge, track your progress and create quizzes.");
	await captureScrollablePage("welcome-desktop", ".welcomePage .sapMPageEnableScrolling");

	await goto("#/quizzes", null, 'input[placeholder="Search quizzes"]');
	await capture("quiz-library-desktop");

	await goto("#/details/0001", "AI Fundamentals and Facts");
	await capture("quiz-details-desktop");

	const aiClone = page.getByRole("button", {name: "Clone with AI"});
	if (await aiClone.isVisible().catch(() => false)) {
		await aiClone.click();
		await page.waitForTimeout(500);
		await capture("clone-ai-dialog-desktop");
		await closeVisibleDialog();
	}

	await goto("#/details/0001");
	const practice = page.getByRole("button", {name: "Practice"});
	await practice.waitFor({state: "visible"});
	await practice.click();
	await page.waitForURL(/#\/play\/0001\/learning\//);
	await page.waitForTimeout(1200);
	await capture("quiz-play-desktop");

	await goto("#/details/0001");
	const startExam = page.getByRole("button", {name: "Start Exam"});
	await startExam.waitFor({state: "visible"});
	await startExam.click();

	const examDialog = page.getByRole("dialog").filter({hasText: "Exam"});
	await examDialog.waitFor({state: "visible"});
	const inputs = examDialog.locator("input");
	if (await inputs.count() >= 2) {
		await inputs.nth(0).fill("1");
		await inputs.nth(1).fill("30");
	}
	await examDialog.getByRole("button", {name: "Start Exam"}).click();
	await page.waitForURL(/#\/play\/0001\/exam\//);
	await page.waitForTimeout(1200);

	await page.getByRole("button", {name: "Submit Quiz"}).click();
	const submitDialog = page.getByRole("dialog").filter({hasText: "Confirm Submission"});
	await submitDialog.waitFor({state: "visible"});
	await submitDialog.getByRole("button", {name: "Submit"}).click();
	await page.waitForURL(/#\/results$/);
	await page.waitForTimeout(1800);
	await capture("quiz-results-desktop");

	await goto();
	const aiCreate = page.getByRole("button", {name: "Create with AI"});
	if (await aiCreate.isVisible().catch(() => false)) {
		await aiCreate.click();
		await page.waitForTimeout(500);
		await capture("create-ai-dialog-desktop");
		await closeVisibleDialog();
	}

	console.log(`Screenshots written to ${outputDir}`);
} finally {
	await browser.close();
}
