Feature: CI/CD Integration Smoke Test

  Background:
    Given the Being client configuration BR-01 is active
    And the user is authenticated as a Senior Marketing Strategist

  @RIAI-6393 @smoke @cicd
  Scenario Outline: Navigation smoke test — landing page to Brief Creation
    Then the user showing the landing page
    When the user clicks the Briefs button in the left sidebar
    Then the Brief Creation page is displayed

    Examples:
      | environment |
      | BR-01       |
