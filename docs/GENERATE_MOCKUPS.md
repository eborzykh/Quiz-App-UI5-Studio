# Task: Generate Reusable UI Layout Mock-ups

## Objective

To create mock-ups of the UI layout which provides sufficient visual guidance to a future rebuild.

## Sources of Truth

Use the following sources in order of priority:

1. Existing Rendered Layout (Primary Source)

Inspect the existing rendered layout of requested object(s) focusing on:
- Examine only the requested page or UI visual objects and relevant UI states.
- Arrangement of sections, component hierarchy and navigation structure.
- Relative dimensions, proportions, alignment and spacing.

2. Project Documentation (Mandatory Constraints)

- `PRD.MD`: Functional requirements.
- `UI_SPEC.MD`: Page structure, elements and behaviour.
- `UI_TEXTS.MD`: UI labels and displayed text.
- Ensure the mock-ups do not contradict these documents.
- If the existing rendered layout contradicts the project documentation, report the discrepancy and request clarification before generating the affected mock-up.

3. DESIGN.MD (Excluded)

- Do not use `DESIGN.MD` as a source of truth.
- Its visual styling may change during future rebuilds.
- Mock-ups must remain independent of the current visual theme.

## Mock-up Requirements

It must be clearly specified which page or object required a mock-up before generating it.

The mock-ups must be generated for the explicitly requested viewport or the currently rendered viewport if not specified.

The mock-ups must include:

- Black-and-white image with white background, black outlines and text.
- Stylistically minimal representations of the UI layout.
- Clear boundaries between objects and sections.
- Readable labels for important UI elements.
- Existing arrangement of sections and components.
- Existing navigation structure and component hierarchy.
- Preserve the relative sizes, proportions, spatial relationships, alignment and spacing of UI elements rather than their exact pixel dimensions, unless explicitly required by the project documentation.
- Represent existing images and icons using simple placeholders, preserving their position, relative dimensions and structural purpose.

The mock-ups must NOT:

- Exactly reproduce the visual appearance of the existing objects.
- Reproduce typography, images, visual themes, decorative styling, shadows, gradients or visual effects.
- Treat current visual styling as a permanent requirement.
- Invent new layout structures or visual elements. 
- Redesign or improve the existing layout.

## Validation

Before finalising each mock-up:

1. Verify structural fidelity against the existing rendered layout, including component arrangement, proportions and spacing.
2. Confirm consistency with PRD.MD, UI_SPEC.MD and UI_TEXTS.MD.
3. Verify that the mock-up is strictly black and white, without reproducing the current visual theme.
4. Confirm that it provides sufficient structural guidance for a future initial implementation.

## Constraints

- Do not modify any existing assets or resources except for the generated mock-ups in docs/mockups/.

## Output

Create or use existing directory:

docs/mockups/

Generate structural mock-ups for application pages.

Use descriptive filenames:

Mockup for a page:

<page-name>.png

Mockup for an object must contain the page name it belongs to:

<page-name>_<object-name>.png