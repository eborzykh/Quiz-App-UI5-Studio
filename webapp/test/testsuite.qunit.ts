import type {SuiteConfiguration} from "sap/ui/test/starter/config";
export default {
	name: "QUnit test suite for the UI5 Application: io.github.eborzykh.quizstudio",
	defaults: {
		page: "ui5://test-resources/io/github/eborzykh/quizstudio/Test.qunit.html?testsuite={suite}&test={name}",
		qunit: {
			version: 2
		},
		sinon: {
			version: 4
		},
		ui5: {
			language: "EN",
			theme: "sap_horizon"
		},
		coverage: {
			only: ["io/github/eborzykh/quizstudio/"],
			never: ["test-resources/io/github/eborzykh/quizstudio/"]
		},
		loader: {
			paths: {
				"io/github/eborzykh/quizstudio": "../"
			}
		}
	},
	tests: {
		"unit/unitTests": {
			title: "Unit tests for io.github.eborzykh.quizstudio"
		},
		"integration/opaTests": {
			title: "Integration tests for io.github.eborzykh.quizstudio",
			page: "ui5://test-resources/io/github/eborzykh/quizstudio/Test.qunit.html?testsuite={suite}&test={name}&mode=demo"
		}
	}
} satisfies SuiteConfiguration;
