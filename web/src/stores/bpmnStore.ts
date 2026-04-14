import { create } from 'zustand';

/**
 * Mock BPMN 2.0 XML – marketing operations workflow.
 * Used as default so the BPMN button works immediately for demo / dev purposes.
 */
export const MOCK_BPMN_XML = `<?xml version="1.0" encoding="utf-8"?>
<bpmn:definitions id="Definitions_1" targetNamespace="" xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" xmlns:bioc="http://bpmn.io/schema/bpmn/biocolor/1.0" xmlns:color="http://www.omg.org/spec/BPMN/non-normative/color/1.0" exporter="Accenture BPM Converter" exporterVersion="1.0">
  <bpmn:process id="Process_pool_1" isExecutable="false">
    <bpmn:startEvent id="A7" name="start" fullName="start" />
    <bpmn:endEvent id="A0" name="end" fullName="end" />
    <bpmn:task id="A6" name="define campaign objectives, budget &amp; success metrics" fullName="define campaign objectives, budget &amp; success metrics" />
    <bpmn:task id="A8" name="ai-driven keyword, competitor &amp; audience analysis" fullName="ai-driven keyword, competitor &amp; audience analysis" />
    <bpmn:task id="A3" name="auto-configure campaign settings &amp; creative assets" fullName="auto-configure campaign settings &amp; creative assets" />
    <bpmn:task id="A4" name="launch &amp; manage campaign via integrated platform" fullName="launch &amp; manage campaign via integrated platform" />
    <bpmn:task id="A14" name="real-time ai performance monitoring &amp; optimization" fullName="real-time ai performance monitoring &amp; optimization" />
    <bpmn:gateway id="A10" name="performance meets targets?" fullName="performance meets targets?" />
    <bpmn:task id="A9" name="automated strategy adjustment &amp; budget reallocation" fullName="automated strategy adjustment &amp; budget reallocation" />
    <bpmn:task id="A1" name="dynamic performance insights &amp; continuous learning" fullName="dynamic performance insights &amp; continuous learning" />
    <bpmn:laneSet id="LaneSet_pool_1">
      <bpmn:lane id="lane_1" name="Unified Marketing Operations">
        <bpmn:flowNodeRef>A7</bpmn:flowNodeRef>
        <bpmn:flowNodeRef>A0</bpmn:flowNodeRef>
        <bpmn:flowNodeRef>A6</bpmn:flowNodeRef>
        <bpmn:flowNodeRef>A8</bpmn:flowNodeRef>
        <bpmn:flowNodeRef>A3</bpmn:flowNodeRef>
        <bpmn:flowNodeRef>A4</bpmn:flowNodeRef>
        <bpmn:flowNodeRef>A14</bpmn:flowNodeRef>
        <bpmn:flowNodeRef>A10</bpmn:flowNodeRef>
        <bpmn:flowNodeRef>A9</bpmn:flowNodeRef>
        <bpmn:flowNodeRef>A1</bpmn:flowNodeRef>
      </bpmn:lane>
    </bpmn:laneSet>
    <bpmn:sequenceFlow id="flow_1" sourceRef="A7" targetRef="A6" />
    <bpmn:sequenceFlow id="flow_2" sourceRef="A6" targetRef="A8" />
    <bpmn:sequenceFlow id="flow_3" sourceRef="A8" targetRef="A3" />
    <bpmn:sequenceFlow id="flow_4" sourceRef="A3" targetRef="A4" />
    <bpmn:sequenceFlow id="flow_5" sourceRef="A4" targetRef="A14" />
    <bpmn:sequenceFlow id="flow_6" sourceRef="A14" targetRef="A10" />
    <bpmn:sequenceFlow id="flow_7" sourceRef="A10" targetRef="A1" name="Yes" />
    <bpmn:sequenceFlow id="flow_8" sourceRef="A10" targetRef="A9" name="No" />
    <bpmn:sequenceFlow id="flow_9" sourceRef="A9" targetRef="A3" />
    <bpmn:sequenceFlow id="flow_10" sourceRef="A1" targetRef="A0" />
  </bpmn:process>
  <bpmndi:BPMNDiagram id="BPMNDiagram_1">
    <bpmndi:BPMNPlane id="BPMNPlane_1" bpmnElement="Process_pool_1">
      <bpmndi:BPMNShape id="A7_di" bpmnElement="A7" bioc:fill="#FFF1F1" color:background-color="#FFF1F1">
        <dc:Bounds x="200" y="20" width="40" height="40" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="A0_di" bpmnElement="A0" bioc:fill="#FFF1F1" color:background-color="#FFF1F1">
        <dc:Bounds x="1810" y="20" width="40" height="40" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="A6_di" bpmnElement="A6" bioc:fill="#CAEDFB" color:background-color="#CAEDFB">
        <dc:Bounds x="370" y="20" width="130" height="50" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="A8_di" bpmnElement="A8" bioc:fill="#CAF2D0" color:background-color="#CAF2D0">
        <dc:Bounds x="550" y="20" width="130" height="50" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="A3_di" bpmnElement="A3" bioc:fill="#CAEDFB" color:background-color="#CAEDFB">
        <dc:Bounds x="730" y="20" width="130" height="50" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="A4_di" bpmnElement="A4" bioc:fill="#CAF2D0" color:background-color="#CAF2D0">
        <dc:Bounds x="910" y="20" width="130" height="50" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="A14_di" bpmnElement="A14" bioc:fill="#CAF2D0" color:background-color="#CAF2D0">
        <dc:Bounds x="1090" y="20" width="130" height="50" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="A10_di" bpmnElement="A10" bioc:fill="#F1EBFE" color:background-color="#F1EBFE">
        <dc:Bounds x="1270" y="20" width="130" height="50" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="A9_di" bpmnElement="A9" bioc:fill="#CAF2D0" color:background-color="#CAF2D0">
        <dc:Bounds x="1450" y="20" width="130" height="50" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="A1_di" bpmnElement="A1" bioc:fill="#CAF2D0" color:background-color="#CAF2D0">
        <dc:Bounds x="1630" y="20" width="130" height="50" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="lane_1_di" bpmnElement="lane_1">
        <dc:Bounds x="154" y="0" width="1720" height="110" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNEdge id="flow_1_di" bpmnElement="flow_1">
        <di:waypoint x="238" y="40.4" />
        <di:waypoint x="238" y="41.98" />
        <di:waypoint x="370" y="41.98" />
        <di:waypoint x="370" y="43.56" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_2_di" bpmnElement="flow_2">
        <di:waypoint x="500" y="45" />
        <di:waypoint x="550" y="45" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_3_di" bpmnElement="flow_3">
        <di:waypoint x="680" y="45" />
        <di:waypoint x="730" y="45" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_4_di" bpmnElement="flow_4">
        <di:waypoint x="860" y="45" />
        <di:waypoint x="910" y="45" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_5_di" bpmnElement="flow_5">
        <di:waypoint x="1040" y="45" />
        <di:waypoint x="1090" y="45" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_6_di" bpmnElement="flow_6">
        <di:waypoint x="1220" y="45" />
        <di:waypoint x="1272" y="45" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_7_di" bpmnElement="flow_7">
        <di:waypoint x="1335" y="70" />
        <di:waypoint x="1335" y="95" />
        <di:waypoint x="1620" y="95" />
        <di:waypoint x="1620" y="50" />
        <di:waypoint x="1629" y="50" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_8_di" bpmnElement="flow_8">
        <di:waypoint x="1398" y="45" />
        <di:waypoint x="1450" y="45" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_9_di" bpmnElement="flow_9">
        <di:waypoint x="1500" y="68" />
        <di:waypoint x="1500" y="100" />
        <di:waypoint x="715" y="100" />
        <di:waypoint x="715" y="50" />
        <di:waypoint x="729" y="50" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_10_di" bpmnElement="flow_10">
        <di:waypoint x="1760" y="42.59" />
        <di:waypoint x="1760" y="41.63" />
        <di:waypoint x="1812.01" y="41.63" />
        <di:waypoint x="1812.01" y="40.67" />
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`;

/**
 * Minimal store that holds the latest BPMN 2.0 XML detected by the Preview component.
 * The BPMN button in the content-actions bar reads from here and opens a new browser tab.
 */
export interface BpmnStore {
  /** Current BPMN 2.0 XML string (null when no BPMN content is available). */
  bpmnXml: string | null;
  /** Update the stored BPMN XML. */
  setBpmnXml: (xml: string | null) => void;
}

export const useBpmnStore = create<BpmnStore>()((set) => ({
  bpmnXml: MOCK_BPMN_XML,
  setBpmnXml: (xml) => set({ bpmnXml: xml }),
}));
