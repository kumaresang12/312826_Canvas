import { EllipseLoader, Typography } from '@reinvention-ai/canvas-core';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MdCheck } from 'react-icons/md';
import { useParams } from 'react-router-dom';

import { useGetAgentPreview } from '../api/session-api';
import {
  PREVIEW_REQUESTED_FROM_STREAM_EVENT,
  STEP_COMPLETED,
  isStepEventPayload,
} from '../constants/journeyEvents';
import type { StrategyFlowDocument } from '../utils/journeyFlowTypes';

export interface PreviewProps {
  document: StrategyFlowDocument | null;
}

interface StepperStepItem {
  id: string;
  label: string;
  isCompleted: boolean;
  stepIndex: number;
}

// Constants
const START_STEP_NAME = 'Start';
const CHECKMARK_SIZE = 16;

const Preview: React.FC<PreviewProps> = ({ document: doc }) => {
  const steps = doc?.steps ?? [];
  const { projectId } = useParams<{ projectId?: string }>();
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);
  const [currentStepMetadata, setCurrentStepMetadata] = useState<{
    stepId?: string;
    messageId?: string;
    visualizationId?: string;
  } | null>(null);
  const [isStepperVisible, setIsStepperVisible] = useState(false);
  const getAgentPreview = useGetAgentPreview();
  const completedStepsRef = useRef<string[]>([]);

  const hasSteps = doc != null && (steps?.length ?? 0) > 0;

  // Show stepper by default when document is loaded and auto-complete Start step
  useEffect(() => {
    if (hasSteps) {
      setIsStepperVisible(true);
      // Automatically mark Start as completed when journey is loaded (only if not already completed)
      setCompletedSteps((prev) => {
        if (!prev.includes(START_STEP_NAME)) {
          console.log('[Preview] Start step auto-completed when journey loaded');
          return [START_STEP_NAME];
        }
        return prev;
      });
    }
  }, [hasSteps]);

  // Sync ref with state - initialize on mount
  useEffect(() => {
    completedStepsRef.current = completedSteps;
  }, [completedSteps]);

  // Listen for step completion events - completely independent from journey events
  // Use useLayoutEffect to ensure listener is attached before any events fire
  useLayoutEffect(() => {
    const handleStepCompleted = (event: Event) => {
      const customEvent = event as CustomEvent;
      const payload = customEvent.detail;

      if (isStepEventPayload(payload) && payload.type === STEP_COMPLETED) {
        const stepName = payload.stepName;

        // Get current state from ref to avoid stale closures
        const currentSteps = completedStepsRef.current;

        // Only update if step is not already completed
        if (currentSteps.includes(stepName)) {
          return;
        }

        // Store metadata (UUIDs) for the current step
        setCurrentStepMetadata({
          stepId: payload.stepId,
          messageId: payload.messageId,
          visualizationId: payload.visualizationId,
        });

        // Create a new array to ensure React detects the change
        const next = [...currentSteps, stepName];

        // Update state - this will trigger re-render
        setCompletedSteps(next);
        console.log(`[Preview] Step completed: ${stepName}, UUID: ${payload.stepId}`);
        
        // Trigger preview fetch immediately for the newly completed step
        // The useEffect will handle calling fetchPreview with updated metadata
      }
    };

    // Listen for custom step completion events - handled independently in Preview
    // Use capture phase to ensure we catch the event early
    window.addEventListener('step-completed', handleStepCompleted as EventListener, true);

    return () => {
      window.removeEventListener('step-completed', handleStepCompleted as EventListener, true);
    };
  }, []);

  // Listen for preview requested from stream (step_UUID): auto-trigger getAgentPreview like journey API
  useLayoutEffect(() => {
    const handlePreviewRequestedFromStream = async (event: Event) => {
      const customEvent = event as CustomEvent<{ step_UUID: string; projectId?: string }>;
      const { step_UUID, projectId: eventProjectId } = customEvent.detail ?? {};
      if (!step_UUID || typeof step_UUID !== 'string') return;
      const effectiveProjectId = eventProjectId ?? projectId;
      setIsLoadingPreview(true);
      setPreviewError(null);
      try {
        const response = await getAgentPreview(
          effectiveProjectId,
          step_UUID,
          undefined,
          undefined
        );
        if (response?.data) {
          const html = response.data.visualization_output ?? response.data.html;
          if (html && typeof html === 'string') {
            setPreviewHtml(html);
            console.log('[Preview] Loaded agent preview from stream (step_UUID):', step_UUID);
            return;
          }
        }
        setPreviewError('Preview data missing in response');
      } catch (err) {
        console.warn('[Preview] Failed to fetch agent preview from stream:', err);
        setPreviewError(err instanceof Error ? err.message : 'Failed to load preview');
      } finally {
        setIsLoadingPreview(false);
      }
    };
    window.addEventListener(PREVIEW_REQUESTED_FROM_STREAM_EVENT, handlePreviewRequestedFromStream as EventListener);
    return () => {
      window.removeEventListener(PREVIEW_REQUESTED_FROM_STREAM_EVENT, handlePreviewRequestedFromStream as EventListener);
    };
  }, [getAgentPreview, projectId]);

  const stepperItems: StepperStepItem[] = useMemo(() => {
    if (!hasSteps) return [];
    // need to remove this logic if the steps will be coming as required order
    const sortedSteps = [...steps].sort(
      (a, b) => (a.order ?? a.stepIndex ?? 0) - (b.order ?? b.stepIndex ?? 0)
    );

    return [
      {
        id: 'start',
        label: START_STEP_NAME,
        isCompleted: completedSteps.includes(START_STEP_NAME),
        stepIndex: 0,
      },
      ...sortedSteps.map((step, idx) => ({
        id: step.id,
        label: step.title,
        isCompleted: completedSteps.includes(step.title),
        stepIndex: idx + 1,
      })),
    ];
  }, [hasSteps, steps, completedSteps]);

  // Find the last completed step index to determine where the green line should end
  const lastCompletedStepIndex = useMemo(() => {
    if (stepperItems.length === 0) return -1;

    // Find the last index where a step is completed
    return stepperItems.reduce((lastIndex, item, index) => {
      return item.isCompleted ? index : lastIndex;
    }, -1);
  }, [stepperItems]);

  // Calculate the percentage of the line that should be green
  // The line extends to the center of the last completed step's circle
  const greenLinePercentage = useMemo(() => {
    if (lastCompletedStepIndex < 0 || stepperItems.length === 0) {
      return 0;
    }

    // If last step is completed, extend to 100%
    if (lastCompletedStepIndex === stepperItems.length - 1) {
      return 100;
    }

    // Calculate percentage: extend to the center of the last completed step's circle
    // Each step takes up 1/n of the width, so the center of step i is at (i + 0.5) / n
    const totalSteps = stepperItems.length;
    const centerOfLastCompleted = (lastCompletedStepIndex + 0.5) / totalSteps;

    return centerOfLastCompleted * 100;
  }, [lastCompletedStepIndex, stepperItems.length]);

  // Helper function to get HTML based on step name
  const getHtmlForStep = useCallback((stepName: string | null): string => {
    if (!stepName) {
      return '';
    }

    // HTML for Start step
    if (stepName === START_STEP_NAME) {
      return '<div style="font-family: Arial, sans-serif; max-width: 1400px; margin: 0 auto; padding: 40px; background-color: #f5f5f5; text-align: center;"><div style="background-color: #2c3e50; color: white; padding: 40px; border-radius: 8px;"><h1 style="margin: 0 0 20px 0; font-size: 36px;">Journey Started</h1><p style="margin: 0; font-size: 18px; opacity: 0.9;">Your transformation journey has begun. Let\'s proceed with the next steps.</p></div></div>';
    }

    // HTML for Application Portfolio Assessment & Wave Design (Step 1)
    if (stepName === 'Application Portfolio Assessment & Wave Design' || stepName === 'Discovery') {
      return '<div style="font-family: Arial, sans-serif; max-width: 1400px; margin: 0 auto; padding: 20px; background-color: #f5f5f5;"><div style="background-color: #2c3e50; color: white; padding: 30px; margin-bottom: 30px; border-radius: 8px;"><h1 style="margin: 0 0 10px 0; font-size: 32px;">Application Inventory Analysis</h1><p style="margin: 0; font-size: 16px; opacity: 0.9;">Comprehensive Analysis of 200 Applications</p></div><div style="display: grid; grid-template-columns: repeat(5, 1fr); gap: 20px; margin-bottom: 30px;"><div style="background-color: #4CAF50; color: white; padding: 20px; border-radius: 8px; text-align: center;"><div style="font-size: 36px; font-weight: bold; margin-bottom: 5px;">200</div><div style="font-size: 14px;">Total Applications</div></div><div style="background-color: #FF5722; color: white; padding: 20px; border-radius: 8px; text-align: center;"><div style="font-size: 36px; font-weight: bold; margin-bottom: 5px;">$115.9M</div><div style="font-size: 14px;">Total Annual Cost</div></div><div style="background-color: #2196F3; color: white; padding: 20px; border-radius: 8px; text-align: center;"><div style="font-size: 36px; font-weight: bold; margin-bottom: 5px;">18</div><div style="font-size: 14px;">EOL Applications</div></div><div style="background-color: #FF9800; color: white; padding: 20px; border-radius: 8px; text-align: center;"><div style="font-size: 36px; font-weight: bold; margin-bottom: 5px;">42</div><div style="font-size: 14px;">Protected Zone Apps</div></div><div style="background-color: #9C27B0; color: white; padding: 20px; border-radius: 8px; text-align: center;"><div style="font-size: 36px; font-weight: bold; margin-bottom: 5px;">85</div><div style="font-size: 14px;">High Sensitivity</div></div></div><div style="background-color: white; padding: 25px; margin-bottom: 30px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);"><h2 style="margin-top: 0; color: #2c3e50; border-bottom: 3px solid #4CAF50; padding-bottom: 10px;">Key Insights</h2><ul style="line-height: 1.8; color: #333;"><li><strong>Lifecycle Risk:</strong> 18 applications (9%) are End-of-Life, representing $12.4M in annual costs and significant modernization risk</li><li><strong>Cost Concentration:</strong> Top 10 applications account for $27.8M (24%) of total spend, with PAM Service ($3.1M) and Workforce Planning ($3.0M) leading</li><li><strong>Cloud Migration:</strong> Only 31% of applications are Cloud-hosted, while 34% remain On-premise - significant cloud migration opportunity</li><li><strong>Security Posture:</strong> 42 applications (21%) are in Protected Zones with high data sensitivity requiring enhanced security controls</li><li><strong>Vendor Risk:</strong> 15 applications flagged for renewal within 12 months, requiring immediate contract attention</li><li><strong>Legacy Technology:</strong> 8 applications still use Oracle Forms, presenting technical debt and support challenges</li></ul></div><div style="background-color: white; padding: 25px; margin-bottom: 30px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);"><h2 style="margin-top: 0; color: #2c3e50; border-bottom: 3px solid #2196F3; padding-bottom: 10px;">Application Distribution by Hosting Model</h2><table style="width: 100%; border-collapse: collapse; margin-top: 20px;"><thead><tr style="background-color: #2196F3; color: white;"><th style="padding: 12px; text-align: left; border: 1px solid #ddd;">Hosting Model</th><th style="padding: 12px; text-align: center; border: 1px solid #ddd;">Count</th><th style="padding: 12px; text-align: center; border: 1px solid #ddd;">Percentage</th><th style="padding: 12px; text-align: right; border: 1px solid #ddd;">Total Cost (USD)</th></tr></thead><tbody><tr style="background-color: #f9f9f9;"><td style="padding: 12px; border: 1px solid #ddd;">Cloud</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">62</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">31%</td><td style="padding: 12px; text-align: right; border: 1px solid #ddd;">$36,447,392</td></tr><tr><td style="padding: 12px; border: 1px solid #ddd;">SaaS</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">48</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">24%</td><td style="padding: 12px; text-align: right; border: 1px solid #ddd;">$27,964,849</td></tr><tr style="background-color: #f9f9f9;"><td style="padding: 12px; border: 1px solid #ddd;">Hybrid</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">22</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">11%</td><td style="padding: 12px; text-align: right; border: 1px solid #ddd;">$20,869,481</td></tr><tr><td style="padding: 12px; border: 1px solid #ddd;">On-prem</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">68</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">34%</td><td style="padding: 12px; text-align: right; border: 1px solid #ddd;">$30,653,439</td></tr><tr style="background-color: #e3f2fd; font-weight: bold;"><td style="padding: 12px; border: 1px solid #ddd;">TOTAL</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">200</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">100%</td><td style="padding: 12px; text-align: right; border: 1px solid #ddd;">$115,935,161</td></tr></tbody></table></div><div style="background-color: white; padding: 25px; margin-bottom: 30px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);"><h2 style="margin-top: 0; color: #2c3e50; border-bottom: 3px solid #FF9800; padding-bottom: 10px;">Criticality & Lifecycle Analysis</h2><table style="width: 100%; border-collapse: collapse; margin-top: 20px;"><thead><tr style="background-color: #FF9800; color: white;"><th style="padding: 12px; text-align: left; border: 1px solid #ddd;">Lifecycle Status</th><th style="padding: 12px; text-align: center; border: 1px solid #ddd;">Tier-1</th><th style="padding: 12px; text-align: center; border: 1px solid #ddd;">Tier-2</th><th style="padding: 12px; text-align: center; border: 1px solid #ddd;">Tier-3</th><th style="padding: 12px; text-align: center; border: 1px solid #ddd;">Total</th></tr></thead><tbody><tr style="background-color: #f9f9f9;"><td style="padding: 12px; border: 1px solid #ddd;">Active</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">44</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">61</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">38</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd; font-weight: bold;">143</td></tr><tr><td style="padding: 12px; border: 1px solid #ddd;">Aging</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">10</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">15</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">14</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd; font-weight: bold;">39</td></tr><tr style="background-color: #ffebee;"><td style="padding: 12px; border: 1px solid #ddd;"><strong>End-of-Life</strong></td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">4</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">6</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd;">8</td><td style="padding: 12px; text-align: center; border: 1px solid #ddd; font-weight: bold;">18</td></tr></tbody></table></div><div style="background-color: white; padding: 25px; margin-bottom: 30px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);"><h2 style="margin-top: 0; color: #2c3e50; border-bottom: 3px solid #9C27B0; padding-bottom: 10px;">Top 15 Applications by Annual Cost</h2><table style="width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 14px;"><thead><tr style="background-color: #9C27B0; color: white;"><th style="padding: 10px; text-align: left; border: 1px solid #ddd;">App ID</th><th style="padding: 10px; text-align: left; border: 1px solid #ddd;">Application Name</th><th style="padding: 10px; text-align: left; border: 1px solid #ddd;">Domain</th><th style="padding: 10px; text-align: center; border: 1px solid #ddd;">Lifecycle</th><th style="padding: 10px; text-align: center; border: 1px solid #ddd;">Criticality</th><th style="padding: 10px; text-align: right; border: 1px solid #ddd;">Annual Cost</th></tr></thead><tbody><tr style="background-color: #f9f9f9;"><td style="padding: 10px; border: 1px solid #ddd;">APP-012</td><td style="padding: 10px; border: 1px solid #ddd;">PAM Service</td><td style="padding: 10px; border: 1px solid #ddd;">Security</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">Active</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">Tier-2</td><td style="padding: 10px; text-align: right; border: 1px solid #ddd;">$3,148,072</td></tr><tr><td style="padding: 10px; border: 1px solid #ddd;">APP-154</td><td style="padding: 10px; border: 1px solid #ddd;">Workforce Planning Service</td><td style="padding: 10px; border: 1px solid #ddd;">HR</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">Active</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">Tier-3</td><td style="padding: 10px; text-align: right; border: 1px solid #ddd;">$3,030,431</td></tr><tr style="background-color: #f9f9f9;"><td style="padding: 10px; border: 1px solid #ddd;">APP-157</td><td style="padding: 10px; border: 1px solid #ddd;">BOM Mgmt Service</td><td style="padding: 10px; border: 1px solid #ddd;">Engineering</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">Active</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">Tier-1</td><td style="padding: 10px; text-align: right; border: 1px solid #ddd;">$2,916,261</td></tr><tr><td style="padding: 10px; border: 1px solid #ddd;">APP-172</td><td style="padding: 10px; border: 1px solid #ddd;">Maintenance Service</td><td style="padding: 10px; border: 1px solid #ddd;">Manufacturing</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">Active</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">Tier-2</td><td style="padding: 10px; text-align: right; border: 1px solid #ddd;">$2,554,510</td></tr></tbody></table></div></div>';
    }

    // HTML for AWS Landing Zone & Cloud Foundation Setup (Step 2) or North Star Definition
    if (stepName === 'AWS Landing Zone & Cloud Foundation Setup' || stepName === 'North Star Definition') {
      return '<div style="font-family: Arial, sans-serif; max-width: 1400px; margin: 0 auto; padding: 20px; background-color: #f5f5f5;">    <div style="background-color: #2c3e50; color: white; padding: 30px; margin-bottom: 30px; border-radius: 8px;">        <h1 style="margin: 0 0 10px 0; font-size: 32px;">Application Inventory Analysis Report</h1>        <p style="margin: 0; font-size: 16px; opacity: 0.9;">Comprehensive Analysis of 200 Applications</p>    </div>    <div style="display: grid; grid-template-columns: repeat(5, 1fr); gap: 15px; margin-bottom: 30px;">        <div style="background-color: #3498db; color: white; padding: 20px; border-radius: 8px; text-align: center;">            <div style="font-size: 36px; font-weight: bold; margin-bottom: 5px;">200</div>            <div style="font-size: 14px;">Total Applications</div>        </div>        <div style="background-color: #e74c3c; color: white; padding: 20px; border-radius: 8px; text-align: center;">            <div style="font-size: 36px; font-weight: bold; margin-bottom: 5px;">$109.8M</div>            <div style="font-size: 14px;">Total Annual Cost</div>        </div>        <div style="background-color: #f39c12; color: white; padding: 20px; border-radius: 8px; text-align: center;">            <div style="font-size: 36px; font-weight: bold; margin-bottom: 5px;">12</div>            <div style="font-size: 14px;">End-of-Life Apps</div>        </div>        <div style="background-color: #27ae60; color: white; padding: 20px; border-radius: 8px; text-align: center;">            <div style="font-size: 36px; font-weight: bold; margin-bottom: 5px;">35</div>            <div style="font-size: 14px;">Protected Zone Apps</div>        </div>        <div style="background-color: #9b59b6; color: white; padding: 20px; border-radius: 8px; text-align: center;">            <div style="font-size: 36px; font-weight: bold; margin-bottom: 5px;">22</div>            <div style="font-size: 14px;">Renewal Due &lt;12mo</div>        </div>    </div>    <div style="background-color: white; padding: 25px; margin-bottom: 30px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">        <h2 style="margin-top: 0; color: #2c3e50; border-bottom: 3px solid #3498db; padding-bottom: 10px;">Complete Application Inventory</h2>        <div style="overflow-x: auto;">            <table style="width: 100%; border-collapse: collapse; font-size: 13px;">                <thead>                    <tr style="background-color: #34495e; color: white;">                        <th style="padding: 12px; text-align: left; border: 1px solid #ddd;">App ID</th>                        <th style="padding: 12px; text-align: left; border: 1px solid #ddd;">App Name</th>                        <th style="padding: 12px; text-align: left; border: 1px solid #ddd;">Domain</th>                        <th style="padding: 12px; text-align: left; border: 1px solid #ddd;">Owner</th>                        <th style="padding: 12px; text-align: left; border: 1px solid #ddd;">Hosting</th>                        <th style="padding: 12px; text-align: left; border: 1px solid #ddd;">Tech Stack</th>                        <th style="padding: 12px; text-align: right; border: 1px solid #ddd;">Annual Cost</th>                        <th style="padding: 12px; text-align: center; border: 1px solid #ddd;">Lifecycle</th>                        <th style="padding: 12px; text-align: center; border: 1px solid #ddd;">Criticality</th>                        <th style="padding: 12px; text-align: center; border: 1px solid #ddd;">Data Sensitivity</th>                    </tr>                </thead>                <tbody>                    <tr style="background-color: #f9f9f9;">                        <td style="padding: 10px; border: 1px solid #ddd;">APP-001</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Case Mgmt Service</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Customer Service</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Customer IT</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Cloud</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Managed API Gateway</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: right;">$315,514</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;"><span style="background-color: #f39c12; color: white; padding: 3px 8px; border-radius: 3px; font-size: 11px;">Aging</span></td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;">Tier-2</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;">Med</td>                    </tr>                    <tr style="background-color: white;">                        <td style="padding: 10px; border: 1px solid #ddd;">APP-002</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Change Control Service</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Engineering</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Engineering IT</td>                        <td style="padding: 10px; border: 1px solid #ddd;">SaaS</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Dynamics</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: right;">$130,707</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;"><span style="background-color: #f39c12; color: white; padding: 3px 8px; border-radius: 3px; font-size: 11px;">Aging</span></td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;">Tier-1</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;">Low</td>                    </tr>                    <tr style="background-color: #f9f9f9;">                        <td style="padding: 10px; border: 1px solid #ddd;">APP-003</td>                        <td style="padding: 10px; border: 1px solid #ddd;">DevOps Service</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Integration & Platform</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Integration IT</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Hybrid</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Python</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: right;">$829,201</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;"><span style="background-color: #27ae60; color: white; padding: 3px 8px; border-radius: 3px; font-size: 11px;">Active</span></td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;">Tier-1</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;">High</td>                    </tr>                    <tr style="background-color: white;">                        <td style="padding: 10px; border: 1px solid #ddd;">APP-004</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Knowledge Base Service</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Customer Service</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Customer IT</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Cloud</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Node.js</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: right;">$620,555</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;"><span style="background-color: #27ae60; color: white; padding: 3px 8px; border-radius: 3px; font-size: 11px;">Active</span></td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;">Tier-3</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;">Med</td>                    </tr>                    <tr style="background-color: #f9f9f9;">                        <td style="padding: 10px; border: 1px solid #ddd;">APP-005</td>                        <td style="padding: 10px; border: 1px solid #ddd;">AP/Invoice Service</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Finance</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Finance IT</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Cloud</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Tableau/Power BI</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: right;">$415,544</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;"><span style="background-color: #27ae60; color: white; padding: 3px 8px; border-radius: 3px; font-size: 11px;">Active</span></td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;">Tier-2</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;">Med</td>                    </tr>                    <tr style="background-color: white;">                        <td style="padding: 10px; border: 1px solid #ddd;">APP-006</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Contact Center Service</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Customer Service</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Customer IT</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Hybrid</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Dynamics</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: right;">$779,963</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;"><span style="background-color: #27ae60; color: white; padding: 3px 8px; border-radius: 3px; font-size: 11px;">Active</span></td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;">Tier-2</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;">High</td>                    </tr>                    <tr style="background-color: #f9f9f9;">                        <td style="padding: 10px; border: 1px solid #ddd;">APP-007</td>                        <td style="padding: 10px; border: 1px solid #ddd;">iPaaS Service</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Integration & Platform</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Integration IT</td>                        <td style="padding: 10px; border: 1px solid #ddd;">SaaS</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Salesforce</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: right;">$899,245</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;"><span style="background-color: #27ae60; color: white; padding: 3px 8px; border-radius: 3px; font-size: 11px;">Active</span></td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;">Tier-1</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: center;">Med</td>                    </tr>                    <tr style="background-color: white;">                        <td style="padding: 10px; border: 1px solid #ddd;">APP-008</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Plant Scheduling Service</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Manufacturing</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Manufacturing IT</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Cloud</td>                        <td style="padding: 10px; border: 1px solid #ddd;">Python</td>                        <td style="padding: 10px; border: 1px solid #ddd; text-align: right;">$280,078</td></tr></tbody></table></div></div>';
    }

    // HTML for Migration Tooling & Automation Framework (Step 3) or Program Definition
    if (
      stepName === 'Migration Tooling & Automation Framework' ||
      stepName === 'Program Definition'
    ) {
      return '<div style="font-family: Arial, sans-serif; max-width: 1200px; margin: 0 auto; padding: 30px; background-color: #f5f5f5;"><div style="background-color: #3498db; color: white; padding: 25px; margin-bottom: 20px; border-radius: 8px;"><h1 style="margin: 0 0 10px 0; font-size: 24px;">Program Definition</h1><p style="margin: 0; font-size: 14px; opacity: 0.9;">Strategic Program Overview</p></div><div style="background-color: white; padding: 25px; margin-bottom: 20px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);"><h2 style="margin-top: 0; color: #2c3e50; font-size: 20px; border-bottom: 2px solid #3498db; padding-bottom: 8px;">Program Objectives</h2><ul style="line-height: 1.8; color: #333; padding-left: 20px;"><li>Modernize application portfolio</li><li>Reduce operational costs by 25%</li><li>Improve security posture</li><li>Accelerate cloud migration</li></ul></div><div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px;"><div style="background-color: #27ae60; color: white; padding: 20px; border-radius: 8px; text-align: center;"><div style="font-size: 28px; font-weight: bold; margin-bottom: 5px;">12</div><div style="font-size: 13px;">Months Duration</div></div><div style="background-color: #e74c3c; color: white; padding: 20px; border-radius: 8px; text-align: center;"><div style="font-size: 28px; font-weight: bold; margin-bottom: 5px;">$15M</div><div style="font-size: 13px;">Budget</div></div><div style="background-color: #f39c12; color: white; padding: 20px; border-radius: 8px; text-align: center;"><div style="font-size: 28px; font-weight: bold; margin-bottom: 5px;">5</div><div style="font-size: 13px;">Workstreams</div></div></div></div>';
    }

    // HTML for Phased Migration Execution & Cutover (Step 4) or Process Definition
    if (
      stepName === 'Phased Migration Execution & Cutover' ||
      stepName === 'Process Definition'
    ) {
      return '<div style="font-family: Arial, sans-serif; max-width: 1200px; margin: 0 auto; padding: 30px; background-color: #f5f5f5;"><div style="background-color: #9b59b6; color: white; padding: 25px; margin-bottom: 20px; border-radius: 8px;"><h1 style="margin: 0 0 10px 0; font-size: 24px;">Process Definition</h1><p style="margin: 0; font-size: 14px; opacity: 0.9;">Key Business Processes</p></div><div style="background-color: white; padding: 25px; margin-bottom: 20px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);"><h2 style="margin-top: 0; color: #2c3e50; font-size: 20px; border-bottom: 2px solid #9b59b6; padding-bottom: 8px;">Core Processes</h2><table style="width: 100%; border-collapse: collapse; margin-top: 15px;"><thead><tr style="background-color: #9b59b6; color: white;"><th style="padding: 10px; text-align: left; border: 1px solid #ddd;">Process</th><th style="padding: 10px; text-align: center; border: 1px solid #ddd;">Status</th><th style="padding: 10px; text-align: center; border: 1px solid #ddd;">Priority</th></tr></thead><tbody><tr style="background-color: #f9f9f9;"><td style="padding: 10px; border: 1px solid #ddd;">Application Discovery</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;"><span style="background-color: #27ae60; color: white; padding: 3px 8px; border-radius: 3px; font-size: 11px;">Active</span></td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">High</td></tr><tr><td style="padding: 10px; border: 1px solid #ddd;">Assessment & Analysis</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;"><span style="background-color: #f39c12; color: white; padding: 3px 8px; border-radius: 3px; font-size: 11px;">Pending</span></td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">High</td></tr><tr style="background-color: #f9f9f9;"><td style="padding: 10px; border: 1px solid #ddd;">Modernization Planning</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;"><span style="background-color: #e74c3c; color: white; padding: 3px 8px; border-radius: 3px; font-size: 11px;">Not Started</span></td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">Medium</td></tr></tbody></table></div></div>';
    }

    // HTML for Cost Optimization & FinOps Framework (Step 5) or Implementation Planning
    if (
      stepName === 'Cost Optimization & FinOps Framework' ||
      stepName === 'Implementation Planning'
    ) {
      return '<div style="font-family: Arial, sans-serif; max-width: 1200px; margin: 0 auto; padding: 30px; background-color: #f5f5f5;"><div style="background-color: #16a085; color: white; padding: 25px; margin-bottom: 20px; border-radius: 8px;"><h1 style="margin: 0 0 10px 0; font-size: 24px;">Implementation Planning</h1><p style="margin: 0; font-size: 14px; opacity: 0.9;">Detailed Implementation Roadmap</p></div><div style="background-color: white; padding: 25px; margin-bottom: 20px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);"><h2 style="margin-top: 0; color: #2c3e50; font-size: 20px; border-bottom: 2px solid #16a085; padding-bottom: 8px;">Implementation Phases</h2><table style="width: 100%; border-collapse: collapse; margin-top: 15px;"><thead><tr style="background-color: #16a085; color: white;"><th style="padding: 10px; text-align: left; border: 1px solid #ddd;">Phase</th><th style="padding: 10px; text-align: center; border: 1px solid #ddd;">Duration</th><th style="padding: 10px; text-align: center; border: 1px solid #ddd;">Resources</th><th style="padding: 10px; text-align: center; border: 1px solid #ddd;">Status</th></tr></thead><tbody><tr style="background-color: #f9f9f9;"><td style="padding: 10px; border: 1px solid #ddd;">Phase 1: Foundation</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">3 months</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">15 FTE</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;"><span style="background-color: #f39c12; color: white; padding: 3px 8px; border-radius: 3px; font-size: 11px;">Planned</span></td></tr><tr><td style="padding: 10px; border: 1px solid #ddd;">Phase 2: Migration</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">6 months</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">25 FTE</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;"><span style="background-color: #e74c3c; color: white; padding: 3px 8px; border-radius: 3px; font-size: 11px;">Pending</span></td></tr><tr style="background-color: #f9f9f9;"><td style="padding: 10px; border: 1px solid #ddd;">Phase 3: Optimization</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">3 months</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">10 FTE</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;"><span style="background-color: #e74c3c; color: white; padding: 3px 8px; border-radius: 3px; font-size: 11px;">Pending</span></td></tr></tbody></table></div><div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px;"><div style="background-color: #16a085; color: white; padding: 20px; border-radius: 8px; text-align: center;"><div style="font-size: 28px; font-weight: bold; margin-bottom: 5px;">12</div><div style="font-size: 13px;">Months Total</div></div><div style="background-color: #e74c3c; color: white; padding: 20px; border-radius: 8px; text-align: center;"><div style="font-size: 28px; font-weight: bold; margin-bottom: 5px;">50</div><div style="font-size: 13px;">Total FTE</div></div><div style="background-color: #f39c12; color: white; padding: 20px; border-radius: 8px; text-align: center;"><div style="font-size: 28px; font-weight: bold; margin-bottom: 5px;">$15M</div><div style="font-size: 13px;">Budget Allocated</div></div></div></div>';
    }

    // HTML for Post-Migration Stabilization & Governance (Step 6) or Risk Assessment or Final Review
    if (
      stepName === 'Post-Migration Stabilization & Governance' ||
      stepName === 'Risk Assessment' ||
      stepName === 'Final Review'
    ) {
      return '<div style="font-family: Arial, sans-serif; max-width: 1200px; margin: 0 auto; padding: 30px; background-color: #f5f5f5;"><div style="background-color: #27ae60; color: white; padding: 25px; margin-bottom: 20px; border-radius: 8px;"><h1 style="margin: 0 0 10px 0; font-size: 24px;">Final Review</h1><p style="margin: 0; font-size: 14px; opacity: 0.9;">Strategy Approval & Sign-off</p></div><div style="background-color: white; padding: 25px; margin-bottom: 20px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);"><h2 style="margin-top: 0; color: #2c3e50; font-size: 20px; border-bottom: 2px solid #27ae60; padding-bottom: 8px;">Review Checklist</h2><table style="width: 100%; border-collapse: collapse; margin-top: 15px;"><thead><tr style="background-color: #27ae60; color: white;"><th style="padding: 10px; text-align: left; border: 1px solid #ddd;">Review Item</th><th style="padding: 10px; text-align: center; border: 1px solid #ddd;">Status</th><th style="padding: 10px; text-align: left; border: 1px solid #ddd;">Reviewer</th><th style="padding: 10px; text-align: center; border: 1px solid #ddd;">Date</th></tr></thead><tbody><tr style="background-color: #f9f9f9;"><td style="padding: 10px; border: 1px solid #ddd;">Strategy Alignment</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;"><span style="background-color: #27ae60; color: white; padding: 3px 8px; border-radius: 3px; font-size: 11px;">Approved</span></td><td style="padding: 10px; border: 1px solid #ddd;">CTO</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">2024-01-15</td></tr><tr><td style="padding: 10px; border: 1px solid #ddd;">Budget Approval</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;"><span style="background-color: #27ae60; color: white; padding: 3px 8px; border-radius: 3px; font-size: 11px;">Approved</span></td><td style="padding: 10px; border: 1px solid #ddd;">CFO</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">2024-01-16</td></tr><tr style="background-color: #f9f9f9;"><td style="padding: 10px; border: 1px solid #ddd;">Risk Assessment</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;"><span style="background-color: #27ae60; color: white; padding: 3px 8px; border-radius: 3px; font-size: 11px;">Approved</span></td><td style="padding: 10px; border: 1px solid #ddd;">Risk Manager</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">2024-01-17</td></tr><tr><td style="padding: 10px; border: 1px solid #ddd;">Implementation Plan</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;"><span style="background-color: #27ae60; color: white; padding: 3px 8px; border-radius: 3px; font-size: 11px;">Approved</span></td><td style="padding: 10px; border: 1px solid #ddd;">Program Manager</td><td style="padding: 10px; text-align: center; border: 1px solid #ddd;">2024-01-18</td></tr></tbody></table></div><div style="background-color: #e8f8f5; padding: 20px; border-radius: 8px; border-left: 4px solid #27ae60;"><h3 style="margin-top: 0; color: #27ae60;">Strategy Status: Approved</h3><p style="margin: 0; color: #2c3e50; line-height: 1.6;">All review items have been completed and approved. The strategy is ready for implementation. Next steps include resource allocation and kick-off planning.</p></div></div>';
    }

    // Default: return empty string if step not recognized
    return '';
  }, []);

  const fetchPreview = useCallback(async () => {
    setIsLoadingPreview(true);
    setPreviewError(null);

    try {
      const currentStep =
        completedSteps.length > 0 ? completedSteps[completedSteps.length - 1] : null;
      
      // Try to use visualization API if we have the stepId (UUID)
      if (currentStepMetadata?.stepId && projectId && projectId !== 'mock') {
        try {
          console.log(`[Preview] Fetching visualization for step UUID: ${currentStepMetadata.stepId}`);
          const response = await getAgentPreview(
            projectId,
            currentStepMetadata.stepId,
            currentStepMetadata.messageId,
            currentStepMetadata.visualizationId
          );
          // Extract HTML from the visualization data structure
          // The backend returns data: { visualization_output: "<html>..." }
          if (response?.data) {
            const html = response.data.visualization_output || response.data.html;
            if (html && typeof html === 'string') {
              console.log(`[Preview] Successfully loaded visualization from API for step: ${currentStep}`);
              setPreviewHtml(html);
              return;
            }
          }
        } catch (apiError) {
          console.warn('Visualization API failed, falling back to mock data:', apiError);
          // Fall through to mock data
        }
      }

      // Use mock data for testing or fallback
      console.log(`[Preview] Using mock data for step: ${currentStep}`);
      const stepHtml = getHtmlForStep(currentStep);
      if (stepHtml) {
        setPreviewHtml(stepHtml);
        return;
      }

      // Fallback mock HTML
      const fallbackHtml =
        '<div style="font-family: Arial, sans-serif; max-width: 1400px; margin: 0 auto; padding: 20px; background-color: #f5f5f5;"><div style="background-color: #2c3e50; color: white; padding: 30px; margin-bottom: 30px; border-radius: 8px;"><h1 style="margin: 0 0 10px 0; font-size: 32px;">Application Inventory Analysis</h1><p style="margin: 0; font-size: 16px; opacity: 0.9;">Comprehensive Analysis of 200 Applications</p></div></div>';
      setPreviewHtml(fallbackHtml);
    } catch (error) {
      console.error('Failed to fetch preview:', error);
      setPreviewError(error instanceof Error ? error.message : 'Failed to load preview');
    } finally {
      setIsLoadingPreview(false);
    }
  }, [getAgentPreview, projectId, completedSteps, currentStepMetadata, getHtmlForStep]);

  // Fetch preview when projectId or completedSteps changes
  useEffect(() => {
    fetchPreview();
  }, [fetchPreview]);

  // Show loading state
  if (isLoadingPreview) {
    return (
      <div
        className="preview"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}
      >
        <EllipseLoader size={64} speed={2} />
      </div>
    );
  }

  // Show error state
  if (previewError) {
    return (
      <div className="preview" style={{ padding: '40px', textAlign: 'center' }}>
        <Typography variant="h3" style={{ color: 'var(--color-error)', marginBottom: '16px' }}>
          Failed to Load Data
        </Typography>
        <Typography variant="body-md">{previewError}</Typography>
      </div>
    );
  }

  return (
    <div className="preview">
      {/* Stepper: show when document has steps and stepper is visible */}
      {hasSteps && isStepperVisible && (
        <div className="preview__stepper-scroll">
          <div
            className="preview__stepper"
            style={
              {
                '--green-line-percentage': `${greenLinePercentage}%`,
                minWidth: `${stepperItems.length * 250}px`, // Force minimum width based on step count
              } as React.CSSProperties
            }
            data-green-percentage={greenLinePercentage}
            data-step-count={stepperItems.length}
          >
            {stepperItems.map((item, index) => (
              <div
                key={`${item.id}-${index}`}
                className={`preview__step ${item.isCompleted ? 'preview__step--completed' : ''}`}
                data-step-id={item.id}
                data-completed={item.isCompleted}
              >
                <div className="preview__circle">
                  <MdCheck size={CHECKMARK_SIZE} />
                </div>

                <Typography variant="caption" as="span" className="preview__label">
                  {item.label}
                </Typography>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty state when no document or no steps */}
      {!hasSteps && (
        <div className="preview__empty">
          <Typography variant="body-md" as="p" className="preview__empty-text">
            No steps yet. Add steps to your journey to see them here.
          </Typography>
        </div>
      )}

      {/* HTML Preview */}
      {previewHtml && (
        <div
          key={completedSteps[completedSteps.length - 1] || 'initial'}
          className="preview__html-container"
        >
          <div dangerouslySetInnerHTML={{ __html: previewHtml }} />
        </div>
      )}
    </div>
  );
};

export default Preview;
