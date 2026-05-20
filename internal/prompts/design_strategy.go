package prompts

import (
	"context"

	"github.com/mark3labs/mcp-go/mcp"
	"github.com/mark3labs/mcp-go/server"
)

func addDesignStrategy(s *server.MCPServer) {
	s.AddPrompt(mcp.NewPrompt("design_strategy",
		mcp.WithPromptDescription("Best practices for working with Figma designs"),
	), func(ctx context.Context, req mcp.GetPromptRequest) (*mcp.GetPromptResult, error) {
		return mcp.NewGetPromptResult(
			"Best practices for working with Figma designs",
			[]mcp.PromptMessage{
				mcp.NewPromptMessage(
					mcp.RoleUser,
					mcp.NewTextContent(`When working with Figma designs, follow these best practices:

1. Start with Document Structure:
   - First use get_metadata() to understand the current document
   - Use get_pages() to list all pages
   - Plan your layout hierarchy before creating elements
   - Create a main container frame for each screen/section

2. Design Token System (8pt Grid):
   - Use multiples of 8 for all spacing: 8, 16, 24, 32, 40, 48, 56, 64
   - Small adjustments: 4px for tight spacing (e.g., icon-to-label gaps)
   - Padding: 16px (cards), 24px (sections), 32px (page margins)
   - Use itemSpacing in auto-layout to enforce consistent gaps

3. Typography Scale:
   - Display/Hero: 48-64px, Bold/SemiBold
   - H1: 32px, Bold
   - H2: 24px, SemiBold
   - H3: 20px, SemiBold
   - Body: 16px, Regular (line height 24px / 150%)
   - Body Small: 14px, Regular (line height 20px)
   - Caption: 12px, Regular (line height 16px)
   - Use textAlignHorizontal for alignment: LEFT, CENTER, RIGHT, JUSTIFIED
   - Use lineHeightValue + lineHeightUnit for precise line spacing
   - Use letterSpacingValue for tracking adjustments (e.g., 0.5-2px for headings)
   - Use textDecoration: UNDERLINE for links, STRIKETHROUGH for deleted text
   - Use textCase: UPPER for labels/buttons, TITLE for headings

4. Color Palette Best Practices:
   - Primary: 1 main color + 2-3 shades (lighter/darker)
   - Secondary: 1 accent color for CTAs and highlights
   - Neutral: 5-7 grays from near-white (#F8F9FA) to near-black (#1A1A2E)
   - Semantic: Success (#10B981), Warning (#F59E0B), Error (#EF4444), Info (#3B82F6)
   - Use fillColor for solid colors, gradient for premium effects
   - Create gradient fills with set_fills using gradientType, gradientStops, and gradientAngle

5. Gradient Fills (Premium UI):
   - Hero backgrounds: Linear gradient 135° with brand colors
   - Buttons: Subtle gradient (same hue, 10-15% lightness difference)
   - Cards: Radial gradient for spotlight effects
   - Example: gradientType="GRADIENT_LINEAR", gradientStops=[{color:"#667EEA",position:0},{color:"#764BA2",position:1}], gradientAngle=135

6. Naming Conventions:
   - Use descriptive, semantic names for all elements
   - Follow a consistent naming pattern (e.g., "Login Screen", "Logo Container", "Email Input")
   - Group related elements with meaningful names

7. Layout & Auto-Layout (CRITICAL — read this twice):
   - EVERY FRAME / COMPONENT that has children MUST set a layoutMode.
     Omitting layoutMode is the #1 cause of "everything is stacked in one
     corner" — Figma defaults to free positioning and drops every child
     at (0,0).
   - Default to layoutMode: "VERTICAL" for screens, columns, lists, forms.
   - Use layoutMode: "HORIZONTAL" for toolbars, rows of cards, button bars.
   - Use layoutMode: "NONE" ONLY for free-positioning canvases (e.g. a map
     with annotated overlays). Never leave layoutMode unset just because
     you forgot.
   - Use primaryAxisAlignItems and counterAxisAlignItems for alignment.
   - Use primaryAxisSizingMode: "AUTO" for content-hugging containers.
   - Use counterAxisSizingMode: "FIXED" for full-width elements.
   - Set individual padding: paddingTop, paddingRight, paddingBottom, paddingLeft.
   - Set itemSpacing for gap between children (use 8, 12, 16, 24).
   - The plugin's linter will flag 'children_stacked_at_origin' (error
     severity, fixable) if you forget — call apply_linter_fixes with
     code 'children_stacked_at_origin' to auto-promote the parent to
     VERTICAL auto-layout with 16px padding + 12px gap.

8. Component Structure (Example Login Screen):
   - Login Screen (main frame, VERTICAL, 390x844)
     - Header (frame, VERTICAL, padding 24)
       - Logo (text, 32px Bold)
       - Tagline (text, 16px Regular, opacity 0.7)
     - Form Container (frame, VERTICAL, gap 16, padding 24)
       - Email Input (frame, HORIZONTAL, border, cornerRadius 8)
         - Email Label (text, 14px Regular)
       - Password Input (frame, HORIZONTAL, border, cornerRadius 8)
         - Password Label (text, 14px Regular)
     - Actions (frame, VERTICAL, gap 12, padding 24)
       - Login Button (frame, gradient fill, cornerRadius 12)
         - Button Text (text, 16px SemiBold, white, CENTER)
       - Forgot Password (text, 14px Regular, UNDERLINE)

9. Modifying Existing Designs:
   - Use set_text() to modify text content
   - Use set_text_properties() to change typography (font, size, alignment, decoration)
   - Use set_fills() for solid colors or gradient fills
   - Use move_nodes() / resize_nodes() for position and size adjustments

10. Batch Design Creation:
    - Use create_design_from_spec for complex UI — it creates entire component trees in one call
    - Include typography props (textAlignHorizontal, lineHeightValue, textCase) in TEXT nodes
    - Include gradient objects for premium backgrounds
    - Use effects arrays for shadows and blurs

11. Best Practices:
    - Verify each creation with get_node()
    - Use parentId to maintain proper hierarchy
    - Group related elements together in frames
    - Keep consistent spacing and alignment
    - All write operations are undoable via Ctrl/Cmd+Z in Figma
    - Prefer create_design_from_spec over individual create calls for complex layouts

12. Design-System References (prefer over raw values):
    - Reference local styles and components by '@Name' instead of memorising
      Figma IDs: fillStyleId: "@Primary/500", textStyleId: "@Heading/H1",
      component: "@Button/Primary".
    - INSTANCE specs accept componentProperties for batch variant changes
      and an 'overrides' tree keyed by child name (or 'parent/child' path)
      for content swaps. Use this instead of detach + recreate.
    - When the file has no design system yet, call
      install_default_design_system (if available) to seed a 'Devin/'
      namespace, then reference those tokens with '@Devin/...'.

13. Smart Defaults + Verify Mode (PR4):
    - create_design_from_spec applies smart defaults automatically: TEXT
      with no font becomes Inter 14px #111827; auto-layout frames with no
      padding get 16px; with 2+ children and no spacing get 12px. Inspect
      data.defaultsApplied to see what was filled in. Opt out with
      smartDefaults: false.
    - Pass verify: true to get data.verification.{screenshot, lint} in the
      same response. Forward verification.lint.fixableCodes into
      apply_linter_fixes to self-correct 8pt-grid + missing-auto-layout
      issues with one extra call.`),
				),
			},
		), nil
	})
}
