import React, { useState, useEffect, useRef } from 'react';
import {
  Video,
  Mic,
  MicOff,
  VideoOff,
  PhoneOff,
  Share2,
  Hand,
  MessageSquare,
  Users,
  Plus,
  Maximize2,
  Save,
  CheckCircle2,
  PenTool,
  RotateCcw,
  Shield,
  Clock,
  Radio,
  X,
  Send,
  Copy,
  Sparkles,
  Search,
} from 'lucide-react';
import { api } from '../api.js';
import { useRealtime } from '../hooks/useRealtime.js';
import { ConfirmationDialog, useToast } from './ui/index.js';

interface MeetingsViewProps {
  currentRole: string;
  currentUser: any;
  currentTenant: any;
  activeMeeting: any | null;
  meetingRequest?: { title: string; channelId?: string } | null;
  onMeetingRequestHandled?: () => void;
  onJoinMeeting: (meeting: any) => void;
  onLeaveMeeting: () => void;
  onOpenKnowledge: () => void;
}

export const MeetingsView: React.FC<MeetingsViewProps> = ({
  currentRole,
  currentUser,
  currentTenant,
  activeMeeting,
  meetingRequest = null,
  onMeetingRequestHandled,
  onJoinMeeting,
  onLeaveMeeting,
  onOpenKnowledge,
}) => {
  const { pushToast } = useToast();
  const [confirmEndAllOpen, setConfirmEndAllOpen] = useState(false);
  const [meetings, setMeetings] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [meetingSearch, setMeetingSearch] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [preflightOpen, setPreflightOpen] = useState(false);
  const [pendingJoinCode, setPendingJoinCode] = useState('');
  const [pendingTitle, setPendingTitle] = useState('');
  const [pendingChannelId, setPendingChannelId] = useState<string | undefined>();
  const [checkingDevices, setCheckingDevices] = useState(false);
  const [mediaChecked, setMediaChecked] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [deviceNames, setDeviceNames] = useState<string[]>([]);
  const [micLevel, setMicLevel] = useState(0);
  const [preflightMicTest, setPreflightMicTest] = useState(true);
  const [joining, setJoining] = useState(false);
  const [copiedCode, setCopiedCode] = useState('');

  // In-Call state
  const [isMuted, setIsMuted] = useState(true);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'speaker'>('grid');

  // In-Call Drawers
  const [activeDrawer, setActiveDrawer] = useState<'chat' | 'participants' | 'notes' | 'whiteboard' | null>(null);
  const [inCallChatText, setInCallChatText] = useState('');
  const [inCallMessages, setInCallMessages] = useState<any[]>([]);
  const [meetingNotes, setMeetingNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesSavedToast, setNotesSavedToast] = useState(false);
  const [participants, setParticipants] = useState<any[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [notesSavedAt, setNotesSavedAt] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [summaryDraft, setSummaryDraft] = useState('');
  const [actionItems, setActionItems] = useState<string[]>([]);
  const [transcriptConsent, setTranscriptConsent] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcriptError, setTranscriptError] = useState<string | null>(null);
  const [speechLanguage, setSpeechLanguage] = useState('en-US');
  const [notetakerTab, setNotetakerTab] = useState<'notes' | 'transcript' | 'recap'>('notes');
  const allParticipantsConsented = participants.length > 0 && participants.every((participant) => Boolean(participant.transcriptionConsent));

  // Media streams
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const preflightVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenShareVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const iceServersRef = useRef<RTCIceServer[]>([{ urls: 'stun:stun.l.google.com:19302' }]);
  const speechRecognitionRef = useRef<any>(null);
  const micMonitorRef = useRef<{ context: AudioContext; interval: number } | null>(null);
  const deviceCheckGenerationRef = useRef(0);

  // Whiteboard Canvas
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [brushColor, setBrushColor] = useState('#4F7CFF');

  const {
    subscribe,
    joinMeetingRoom,
    leaveMeetingRoom,
    sendMeetingChat,
    sendWhiteboardStroke,
    sendMeetingSignal,
  } = useRealtime();

  const fetchMeetings = async () => {
    try {
      setLoading(true);
      const data = await api.meetings.list();
      setMeetings(data);
    } catch (err: any) {
      console.error('Failed to load meetings:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!meetingRequest) return;
    deviceCheckGenerationRef.current += 1;
    setCheckingDevices(false);
    setPendingTitle(meetingRequest.title);
    setPendingChannelId(meetingRequest.channelId);
    setPendingJoinCode('');
    setIsMuted(true);
    setIsCameraOff(false);
    setMediaChecked(false);
    setMediaError(null);
    setPreflightOpen(true);
    onMeetingRequestHandled?.();
  }, [meetingRequest]);

  const ensurePeerConnection = async (peerUserId: string, shouldOffer = false) => {
    if (!activeMeeting || peerUserId === currentUser?.id) return null;
    const existing = peerConnectionsRef.current.get(peerUserId);
    if (existing) return existing;

    const connection = new RTCPeerConnection({ iceServers: iceServersRef.current });
    peerConnectionsRef.current.set(peerUserId, connection);
    localStreamRef.current?.getTracks().forEach((track) => connection.addTrack(track, localStreamRef.current!));
    connection.onicecandidate = (event) => {
      if (event.candidate) sendMeetingSignal(activeMeeting.id, peerUserId, { candidate: event.candidate.toJSON() });
    };
    connection.ontrack = (event) => {
      const stream = event.streams[0] || new MediaStream([event.track]);
      setRemoteStreams((previous) => ({ ...previous, [peerUserId]: stream }));
    };
    connection.onconnectionstatechange = () => {
      if (connection.connectionState === 'failed' || connection.connectionState === 'closed') {
        connection.close();
        peerConnectionsRef.current.delete(peerUserId);
        setRemoteStreams((previous) => {
          const next = { ...previous };
          delete next[peerUserId];
          return next;
        });
      }
    };

    if (shouldOffer) {
      const offer = await connection.createOffer();
      await connection.setLocalDescription(offer);
      sendMeetingSignal(activeMeeting.id, peerUserId, { description: connection.localDescription?.toJSON() });
    }
    return connection;
  };

  const connectToParticipant = (participant: any) => {
    const peerUserId = participant?.userId;
    if (!peerUserId || peerUserId === currentUser?.id) return;
    const shouldOffer = String(currentUser?.id || '').localeCompare(String(peerUserId)) < 0;
    void ensurePeerConnection(peerUserId, shouldOffer).catch((error) => {
      console.error('Could not start meeting media connection:', error);
    });
  };

  const flushPendingIce = async (peerUserId: string, connection: RTCPeerConnection) => {
    const candidates = pendingIceRef.current.get(peerUserId) || [];
    pendingIceRef.current.delete(peerUserId);
    await Promise.all(candidates.map((candidate) => connection.addIceCandidate(candidate).catch(() => undefined)));
  };

  const handleMeetingSignal = async (signal: any) => {
    if (!signal?.fromUserId || !activeMeeting) return;
    const connection = await ensurePeerConnection(signal.fromUserId);
    if (!connection) return;
    try {
      if (signal.signal?.description) {
        const description = signal.signal.description as RTCSessionDescriptionInit;
        await connection.setRemoteDescription(description);
        await flushPendingIce(signal.fromUserId, connection);
        if (description.type === 'offer') {
          const answer = await connection.createAnswer();
          await connection.setLocalDescription(answer);
          sendMeetingSignal(activeMeeting.id, signal.fromUserId, { description: connection.localDescription?.toJSON() });
        }
      } else if (signal.signal?.renegotiate && String(currentUser?.id || '').localeCompare(String(signal.fromUserId)) < 0 && connection.signalingState === 'stable') {
        const offer = await connection.createOffer();
        await connection.setLocalDescription(offer);
        sendMeetingSignal(activeMeeting.id, signal.fromUserId, { description: connection.localDescription?.toJSON() });
      } else if (signal.signal?.candidate) {
        const candidate = signal.signal.candidate as RTCIceCandidateInit;
        if (connection.remoteDescription) await connection.addIceCandidate(candidate);
        else pendingIceRef.current.set(signal.fromUserId, [...(pendingIceRef.current.get(signal.fromUserId) || []), candidate]);
      }
    } catch (error) {
      console.error('Could not apply meeting media signal:', error);
    }
  };

  useEffect(() => {
    fetchMeetings();
  }, []);

  useEffect(() => {
    if (!activeMeeting) {
      stopMediaTracks();
      return;
    }

    joinMeetingRoom(activeMeeting.id);
    if (localVideoRef.current && localStreamRef.current) localVideoRef.current.srcObject = localStreamRef.current;
    localStreamRef.current?.getAudioTracks().forEach((track) => { track.enabled = !isMuted; });
    localStreamRef.current?.getVideoTracks().forEach((track) => { track.enabled = !isCameraOff; });

    const fetchDetail = async () => {
      try {
        const detail = await api.meetings.get(activeMeeting.id);
        setParticipants(detail.participants || []);
        setMeetingNotes(detail.notes || '');
        setTranscript(detail.transcript || '');
        setSummaryDraft(detail.summary || '');
        setActionItems(detail.actionItems || []);
        setTranscriptConsent(Boolean((detail.participants || []).find((participant: any) => participant.userId === currentUser?.id)?.transcriptionConsent));
        try {
          const config = await api.meetings.iceConfig(activeMeeting.id);
          if (config.iceServers?.length) iceServersRef.current = config.iceServers;
        } catch (error) {
          console.warn('Using public STUN fallback; TURN media relay is not configured.', error);
        }
        (detail.participants || []).forEach(connectToParticipant);
      } catch (err) {
        console.error('Failed to fetch meeting detail:', err);
      }
    };
    void fetchDetail();

    const unsubJoined = subscribe('meeting:participant_joined', (data) => {
      setParticipants((prev) => {
        const next = prev.some((p) => p.userId === data.userId) ? prev : [...prev, data];
        connectToParticipant(data);
        return next;
      });
    });
    const unsubLeft = subscribe('meeting:participant_left', (data) => {
      setParticipants((prev) => prev.filter((p) => p.userId !== data.userId));
      const connection = peerConnectionsRef.current.get(data.userId);
      connection?.close();
      peerConnectionsRef.current.delete(data.userId);
      setRemoteStreams((previous) => {
        const next = { ...previous };
        delete next[data.userId];
        return next;
      });
    });
    const unsubState = subscribe('meeting:participant_state', (data) => {
      setParticipants((prev) => prev.map((p) => (p.userId === data.userId ? { ...p, ...data } : p)));
    });
    const unsubChat = subscribe('meeting:chat_message', (msg) => {
      setInCallMessages((prev) => [...prev, msg]);
    });
    const unsubStroke = subscribe('meeting:whiteboard_stroke', (stroke) => {
      drawRemoteStroke(stroke);
    });
    const unsubEnded = subscribe('meeting:ended', () => {
      pushToast({ tone: 'info', title: 'Meeting ended', message: 'The host ended this huddle session.' });
      onLeaveMeeting();
    });
    const unsubSignal = subscribe('meeting:signal', (signal) => { void handleMeetingSignal(signal); });
    const unsubConsent = subscribe('meeting:transcription_consent', (data) => {
      setParticipants((previous) => previous.map((participant) => participant.userId === data.userId
        ? { ...participant, transcriptionConsent: Boolean(data.consented) }
        : participant));
      if (data.userId === currentUser?.id) setTranscriptConsent(Boolean(data.consented));
    });
    const unsubTranscriptReset = subscribe('meeting:transcription_reset', () => {
      stopTranscription();
      setTranscript('');
      setSummaryDraft('');
      setActionItems([]);
      setTranscriptError('Transcript and its draft recap were cleared because consent changed.');
    });

    return () => {
      unsubJoined();
      unsubLeft();
      unsubState();
      unsubChat();
      unsubStroke();
      unsubEnded();
      unsubSignal();
      unsubConsent();
      unsubTranscriptReset();
      leaveMeetingRoom(activeMeeting.id);
      stopMediaTracks();
    };
  }, [activeMeeting?.id]);

  const stopMicMonitor = () => {
    if (!micMonitorRef.current) return;
    window.clearInterval(micMonitorRef.current.interval);
    void micMonitorRef.current.context.close().catch(() => undefined);
    micMonitorRef.current = null;
    setMicLevel(0);
  };

  const stopMediaTracks = () => {
    speechRecognitionRef.current?.stop?.();
    speechRecognitionRef.current = null;
    peerConnectionsRef.current.forEach((connection) => connection.close());
    peerConnectionsRef.current.clear();
    pendingIceRef.current.clear();
    setRemoteStreams({});
    stopMicMonitor();
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    screenStreamRef.current?.getTracks().forEach((track) => track.stop());
    screenStreamRef.current = null;
  };

  const handleCheckDevices = async () => {
    const generation = ++deviceCheckGenerationRef.current;
    setCheckingDevices(true);
    setMediaError(null);
    setMediaChecked(false);
    setPreflightMicTest(true);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaChecked(true);
      setMediaError('This browser cannot access camera or microphone devices. Join without audio/video or use a secure, supported browser.');
      setCheckingDevices(false);
      return;
    }

    const results = await Promise.allSettled([
      navigator.mediaDevices.getUserMedia({ audio: true, video: false }),
      navigator.mediaDevices.getUserMedia({ audio: false, video: true }),
    ]);
    const mediaTracks = results.flatMap((result) => result.status === 'fulfilled' ? result.value.getTracks() : []);
    if (generation !== deviceCheckGenerationRef.current) {
      mediaTracks.forEach((track) => track.stop());
      return;
    }
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    const stream = new MediaStream(mediaTracks);
    localStreamRef.current = stream;
    stream.getAudioTracks().forEach((track) => { track.enabled = true; });
    stream.getVideoTracks().forEach((track) => { track.enabled = !isCameraOff; });
    if (preflightVideoRef.current) preflightVideoRef.current.srcObject = stream;

    stopMicMonitor();
    if (stream.getAudioTracks().length && typeof AudioContext !== 'undefined') {
      try {
        const context = new AudioContext();
        const analyser = context.createAnalyser();
        analyser.fftSize = 256;
        context.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(analyser);
        const samples = new Uint8Array(analyser.frequencyBinCount);
        const interval = window.setInterval(() => {
          analyser.getByteFrequencyData(samples);
          const level = samples.reduce((sum, value) => sum + value, 0) / Math.max(samples.length, 1) / 255;
          setMicLevel(level);
        }, 100);
        micMonitorRef.current = { context, interval };
      } catch {
        setMicLevel(0);
      }
    }

    const labels = typeof navigator.mediaDevices.enumerateDevices === 'function'
      ? await navigator.mediaDevices.enumerateDevices().catch(() => [] as MediaDeviceInfo[])
      : [];
    setDeviceNames(labels.filter((device) => device.kind === 'audioinput' || device.kind === 'videoinput').map((device) => device.label || (device.kind === 'audioinput' ? 'Microphone detected' : 'Camera detected')));
    const hasMic = stream.getAudioTracks().length > 0;
    const hasCamera = stream.getVideoTracks().length > 0;
    if (!hasMic && !hasCamera) setMediaError('Camera and microphone access were unavailable. You can still join without audio/video.');
    else if (!hasMic || !hasCamera) setMediaError(`Preflight found ${hasMic ? 'a microphone' : 'no microphone'} and ${hasCamera ? 'a camera' : 'no camera'}. You can continue with available devices.`);
    setMediaChecked(true);
    setCheckingDevices(false);
  };

  const handlePreflightConnect = async (withMedia: boolean) => {
    if (withMedia && !mediaChecked) {
      setMediaError('Check your devices before joining, or choose “Join without audio/video”.');
      return;
    }
    if (withMedia && !localStreamRef.current?.getTracks().length) {
      setMediaError('No camera or microphone is ready. Choose “Join without audio/video” to continue.');
      return;
    }
    if (!withMedia) {
      stopMediaTracks();
      setIsMuted(true);
      setIsCameraOff(true);
    } else {
      stopMicMonitor();
    }

    setJoining(true);
    setMediaError(null);
    try {
      let meeting: any;
      if (pendingTitle) {
        meeting = await api.meetings.create({ title: pendingTitle.trim(), channelId: pendingChannelId });
        setNewTitle('');
      } else if (pendingJoinCode) {
        const result = await api.meetings.join(pendingJoinCode.trim());
        meeting = await api.meetings.get(result.meetingId);
        setJoinCode('');
      } else {
        throw new Error('Choose a meeting to start or join.');
      }
      setPreflightOpen(false);
      setPendingJoinCode('');
      setPendingTitle('');
      setPendingChannelId(undefined);
      await fetchMeetings();
      onJoinMeeting(meeting);
    } catch (error: any) {
      setMediaError(error?.message || 'Could not join this meeting. Check the code and try again.');
    } finally {
      setJoining(false);
    }
  };

  const openMeetingPreflight = (code: string) => {
    deviceCheckGenerationRef.current += 1;
    setCheckingDevices(false);
    setPendingJoinCode(code);
    setPendingTitle('');
    setPendingChannelId(undefined);
    setIsMuted(true);
    setIsCameraOff(false);
    setMediaChecked(false);
    setMediaError(null);
    setPreflightOpen(true);
  };

  const copyMeetingCode = async (code: string) => {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(code);
      else throw new Error('Clipboard API unavailable');
    } catch {
      const input = document.createElement('textarea');
      input.value = code;
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.select();
      const copied = document.execCommand('copy');
      input.remove();
      if (!copied) {
        setMediaError('Could not access the clipboard. Select and copy the meeting code manually.');
        return;
      }
    }
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode((current) => current === code ? '' : current), 1800);
  };

  const handleCancelPreflight = () => {
    deviceCheckGenerationRef.current += 1;
    setCheckingDevices(false);
    stopMediaTracks();
    setPreflightOpen(false);
    setPendingJoinCode('');
    setPendingTitle('');
    setPendingChannelId(undefined);
    setMediaError(null);
  };

  const handleToggleMute = async () => {
    const next = !isMuted;
    setIsMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = activeMeeting ? !next : preflightMicTest));
    if (activeMeeting) await api.meetings.updateState(activeMeeting.id, { isMuted: next });
  };

  const handleTogglePreflightMicTest = () => {
    const next = !preflightMicTest;
    setPreflightMicTest(next);
    localStreamRef.current?.getAudioTracks().forEach((track) => { track.enabled = next; });
  };

  const handleToggleCamera = async () => {
    const next = !isCameraOff;
    setIsCameraOff(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => (t.enabled = !next));
    if (activeMeeting) await api.meetings.updateState(activeMeeting.id, { isCameraOff: next });
  };

  const handleToggleHandRaise = async () => {
    const next = !isHandRaised;
    setIsHandRaised(next);
    if (activeMeeting) await api.meetings.updateState(activeMeeting.id, { isHandRaised: next });
  };

  const replaceOutgoingVideo = async (track: MediaStreamTrack | null, mediaStream?: MediaStream) => {
    if (!activeMeeting) return;
    for (const [peerUserId, connection] of peerConnectionsRef.current) {
      const sender = connection.getSenders().find((item) => item.track?.kind === 'video');
      if (sender) await sender.replaceTrack(track);
      else if (track && mediaStream) {
        connection.addTrack(track, mediaStream);
        if (String(currentUser?.id || '').localeCompare(String(peerUserId)) < 0 && connection.signalingState === 'stable') {
          const offer = await connection.createOffer();
          await connection.setLocalDescription(offer);
          sendMeetingSignal(activeMeeting.id, peerUserId, { description: connection.localDescription?.toJSON() });
        } else {
          sendMeetingSignal(activeMeeting.id, peerUserId, { renegotiate: true });
        }
      }
    }
  };

  const handleToggleScreenShare = async () => {
    if (isScreenSharing) {
      const cameraTrack = localStreamRef.current?.getVideoTracks()[0] || null;
      await replaceOutgoingVideo(cameraTrack, localStreamRef.current || undefined);
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      if (screenShareVideoRef.current) screenShareVideoRef.current.srcObject = null;
      setIsScreenSharing(false);
      if (activeMeeting) await api.meetings.updateState(activeMeeting.id, { isScreenSharing: false });
    } else {
      try {
        if (navigator.mediaDevices?.getDisplayMedia) {
          const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
          screenStreamRef.current = stream;
          if (screenShareVideoRef.current) screenShareVideoRef.current.srcObject = stream;
          await replaceOutgoingVideo(stream.getVideoTracks()[0], stream);
          setIsScreenSharing(true);
          if (activeMeeting) await api.meetings.updateState(activeMeeting.id, { isScreenSharing: true });
          stream.getVideoTracks()[0].onended = () => {
            void replaceOutgoingVideo(localStreamRef.current?.getVideoTracks()[0] || null, localStreamRef.current || undefined);
            screenStreamRef.current?.getTracks().forEach((t) => t.stop());
            screenStreamRef.current = null;
            if (screenShareVideoRef.current) screenShareVideoRef.current.srcObject = null;
            setIsScreenSharing(false);
            if (activeMeeting) api.meetings.updateState(activeMeeting.id, { isScreenSharing: false });
          };
        } else {
          setTranscriptError('Screen sharing is unavailable in this browser.');
        }
      } catch (error: any) {
        if (error?.name !== 'NotAllowedError') setTranscriptError(error?.message || 'Could not start screen sharing.');
      }
    }
  };

  const handleCreateInstantMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setPendingTitle(newTitle.trim());
    deviceCheckGenerationRef.current += 1;
    setCheckingDevices(false);
    setPendingJoinCode('');
    setPendingChannelId(undefined);
    setIsMuted(true);
    setIsCameraOff(false);
    setMediaChecked(false);
    setMediaError(null);
    setCreateModalOpen(false);
    setPreflightOpen(true);
  };

  const handleJoinByCode = async (code: string) => {
    if (!code.trim()) return;
    openMeetingPreflight(code.trim());
  };

  const handleLeaveCall = async () => {
    if (activeMeeting) {
      try {
        await api.meetings.leave(activeMeeting.id);
      } catch (err) {
        console.error(err);
      }
    }
    stopMediaTracks();
    setIsMuted(true);
    setIsCameraOff(false);
    onLeaveMeeting();
  };

  const handleEndCallForAll = () => {
    if (!activeMeeting) return;
    setConfirmEndAllOpen(true);
  };

  const confirmEndCallForAll = async () => {
    if (!activeMeeting) return;
    try {
      await api.meetings.end(activeMeeting.id);
      setConfirmEndAllOpen(false);
      handleLeaveCall();
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Could not end meeting', message: err?.message });
    }
  };

  const handleSendInCallChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inCallChatText.trim() || !activeMeeting) return;
    const msg = {
      id: Math.random().toString(),
      senderName: currentUser?.fullName || 'Me',
      text: inCallChatText.trim(),
    };
    sendMeetingChat(activeMeeting.id, msg);
    setInCallMessages((prev) => [...prev, msg]);
    setInCallChatText('');
  };

  const startTranscription = () => {
    if (!transcriptConsent || !allParticipantsConsented) {
      setTranscriptError('Every active attendee must opt in before transcription starts.');
      return;
    }
    const BrowserSpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!BrowserSpeechRecognition) {
      setTranscriptError('Live transcription is not supported in this browser. You can still write and save notes manually.');
      return;
    }

    try {
      const recognition = new BrowserSpeechRecognition();
      recognition.lang = speechLanguage;
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.onresult = (event: any) => {
        const lines: string[] = [];
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          if (event.results[index].isFinal) {
            const text = String(event.results[index][0]?.transcript || '').trim();
            if (text) lines.push(`[${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}] ${currentUser?.fullName || 'You'}: ${text}`);
          }
        }
        if (lines.length) setTranscript((previous) => [previous, ...lines].filter(Boolean).join('\n'));
      };
      recognition.onerror = (event: any) => {
        setTranscriptError(event?.error === 'not-allowed'
          ? 'Microphone access was blocked. Allow microphone access in browser settings and try again.'
          : `Transcription stopped: ${event?.error || 'speech recognition error'}.`);
        setIsTranscribing(false);
      };
      recognition.onend = () => setIsTranscribing(false);
      recognition.start();
      speechRecognitionRef.current = recognition;
      setTranscriptError(null);
      setIsTranscribing(true);
    } catch (error: any) {
      setTranscriptError(error?.message || 'Could not start browser speech recognition.');
    }
  };

  const stopTranscription = () => {
    speechRecognitionRef.current?.stop?.();
    speechRecognitionRef.current = null;
    setIsTranscribing(false);
  };

  const handleTranscriptConsentChange = async (consented: boolean) => {
    if (!activeMeeting) return;
    const previous = transcriptConsent;
    setTranscriptConsent(consented);
    setParticipants((attendees) => attendees.map((participant) => participant.userId === currentUser?.id
      ? { ...participant, transcriptionConsent: consented }
      : participant));
    if (!consented) {
      stopTranscription();
      setTranscript('');
      setSummaryDraft('');
      setActionItems([]);
    }
    try {
      await api.meetings.updateTranscriptionConsent(activeMeeting.id, consented);
    } catch (error: any) {
      setTranscriptConsent(previous);
      setParticipants((attendees) => attendees.map((participant) => participant.userId === currentUser?.id
        ? { ...participant, transcriptionConsent: previous }
        : participant));
      setTranscriptError(error?.message || 'Could not save your transcription consent.');
    }
  };

  useEffect(() => {
    if (isTranscribing && !allParticipantsConsented) {
      stopTranscription();
      setTranscriptError('Transcription stopped because not every active attendee has opted in.');
    }
  }, [isTranscribing, allParticipantsConsented]);

  const generateDraftRecap = () => {
    const source = [meetingNotes, transcript].filter(Boolean).join('\n');
    const sentences = source.split(/\n+|(?<=[.!?])\s+/)
      .map((line) => line.replace(/^\[[^\]]+\]\s*[^:]+:\s*/, '').trim())
      .filter((line) => line.length > 12);
    const unique = Array.from(new Set(sentences));
    const decisions = unique.filter((line) => /\b(decid(?:e|ed|ing)|agreed|approved|finalized|resolved|concluded)\b/i.test(line)).slice(0, 4);
    const actions = unique.filter((line) => /\b(will|must|need to|follow(?: |-)?up|action item|todo|to-do|owner|review|send|create|deliver|complete)\b/i.test(line)).slice(0, 8);
    const keyPoints = unique.filter((line) => !decisions.includes(line) && !actions.includes(line)).slice(0, 3);
    const sections = [
      decisions.length ? `Decisions\n${decisions.map((line) => `• ${line}`).join('\n')}` : '',
      keyPoints.length ? `Key discussion\n${keyPoints.map((line) => `• ${line}`).join('\n')}` : '',
    ].filter(Boolean);
    setSummaryDraft(sections.join('\n\n') || (source ? source.slice(0, 600) : 'Add meeting notes or a transcript to create a draft recap.'));
    setActionItems(actions);
    setTranscriptError(null);
  };

  const getNotesPayload = () => ({ notes: meetingNotes, transcript, summary: summaryDraft, actionItems: actionItems.map((item) => item.trim()).filter(Boolean) });

  const handleSaveMeetingDraft = async () => {
    if (!activeMeeting) return;
    setSavingDraft(true);
    try {
      const response = await api.meetings.updateNotes(activeMeeting.id, getNotesPayload());
      setNotesSavedAt(response.savedAt || new Date().toISOString());
      setTranscriptError(null);
    } catch (error: any) {
      setTranscriptError(error?.message || 'Could not save this meeting draft.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSaveNotesToKnowledge = async () => {
    if (!activeMeeting) return;
    setSavingNotes(true);
    try {
      await api.meetings.saveNotes(activeMeeting.id, getNotesPayload());
      setNotesSavedToast(true);
      setNotesSavedAt(new Date().toISOString());
      setTranscriptError(null);
      setTimeout(() => setNotesSavedToast(false), 3000);
    } catch (err: any) {
      setTranscriptError(err?.message || 'Could not publish the meeting recap.');
    } finally {
      setSavingNotes(false);
    }
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setIsDrawing(true);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.strokeStyle = brushColor;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
    }
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.lineTo(x, y);
      ctx.stroke();
      if (activeMeeting) {
        sendWhiteboardStroke(activeMeeting.id, { x, y, color: brushColor, isDrawing: true });
      }
    }
  };

  const stopDrawing = () => setIsDrawing(false);

  const drawRemoteStroke = (stroke: any) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.strokeStyle = stroke.color || '#4F7CFF';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineTo(stroke.x, stroke.y);
      ctx.stroke();
    }
  };

  const clearWhiteboard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
  };

  const getInitials = (name?: string) =>
    (name || 'U')
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

  const filteredMeetings = meetings.filter((meeting) => {
    const query = meetingSearch.trim().toLocaleLowerCase();
    if (!query) return true;
    return [meeting.title, meeting.meetingCode, meeting.hostName, meeting.notes, meeting.transcript, meeting.summary]
      .some((value) => String(value || '').toLocaleLowerCase().includes(query));
  });

  /* ══════════════════════════════════════════
     ACTIVE IN-CALL STAGE
  ══════════════════════════════════════════ */
  if (activeMeeting) {
    return (
      <div
      className="workspace-route workspace-route--meetings flex-1 flex flex-col h-full overflow-hidden select-none"
        style={{ background: '#070A10' }}
      >
        {/* Top Call Bar */}
        <div
          className="h-14 px-5 flex items-center justify-between shrink-0"
          style={{ background: 'var(--surface-1)', borderBottom: '1px solid var(--border)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2">
              <span className="status-dot status-online" />
              <h2 className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {activeMeeting.title}
              </h2>
            </div>

            {activeMeeting.meetingCode && (
              <button
                onClick={() => void copyMeetingCode(activeMeeting.meetingCode)}
                className="chip chip-blue font-mono cursor-pointer"
                style={{ fontSize: 10 }}
                title={copiedCode === activeMeeting.meetingCode ? 'Meeting code copied' : 'Copy meeting code'}
                aria-label="Copy meeting code"
              >
                {copiedCode === activeMeeting.meetingCode ? <CheckCircle2 className="w-2.5 h-2.5" /> : <Copy className="w-2.5 h-2.5" />}
                {copiedCode === activeMeeting.meetingCode ? 'Copied' : activeMeeting.meetingCode}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="chip chip-green" style={{ fontSize: 10 }}>
              <Shield className="w-3 h-3" />
              Tenant-Isolated Room
            </span>
            <button
              onClick={() => setViewMode(viewMode === 'grid' ? 'speaker' : 'grid')}
              className="btn btn-secondary btn-sm"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>{viewMode === 'grid' ? 'Speaker View' : 'Grid View'}</span>
            </button>
          </div>
        </div>

        {/* Stage + Side Drawer */}
        <div className="flex-1 flex overflow-hidden">
          {/* Video Grid / Screen Share */}
          <div className="flex-1 p-4 overflow-y-auto flex flex-col gap-4">
            {isScreenSharing && (
              <div
                className="rounded-2xl overflow-hidden relative aspect-video max-h-[55vh] flex items-center justify-center"
                style={{ background: '#0B101B', border: '1px solid rgba(79,124,255,0.4)' }}
              >
                <video
                  ref={screenShareVideoRef}
                  autoPlay
                  playsInline
                  className="w-full h-full object-contain"
                />
                <div className="absolute top-3 left-3 chip chip-blue" style={{ fontSize: 10 }}>
                  <Share2 className="w-3 h-3" />
                  Sharing Screen
                </div>
              </div>
            )}

            <div
              className={`grid gap-3 flex-1 ${
                viewMode === 'speaker'
                  ? 'grid-cols-1'
                  : participants.length <= 1
                  ? 'grid-cols-1 max-w-3xl mx-auto w-full'
                  : 'grid-cols-2'
              }`}
            >
              {/* Local User Tile */}
              <div
                className="rounded-2xl overflow-hidden relative flex items-center justify-center min-h-[240px]"
                style={{
                  background: 'radial-gradient(circle at 50% 35%, rgba(79,124,255,0.12), var(--surface-1) 75%)',
                  border: isHandRaised ? '2px solid #D88A17' : '1px solid var(--border-strong)',
                }}
              >
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${isCameraOff ? 'hidden' : 'block'}`}
                />
                {isCameraOff && (
                  <div className="flex flex-col items-center gap-3">
                    <div className="avatar avatar-lg">
                      {getInitials(currentUser?.fullName)}
                    </div>
                    <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                      Camera Off
                    </span>
                  </div>
                )}
                {!isCameraOff && !localStreamRef.current?.getVideoTracks().length && (
                  <div className="flex flex-col items-center gap-3">
                    <div className="avatar avatar-lg">{getInitials(currentUser?.fullName)}</div>
                    <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>Camera unavailable</span>
                  </div>
                )}

                <div
                  className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg flex items-center gap-2 text-xs font-semibold"
                  style={{ background: 'rgba(11,15,23,0.78)', backdropFilter: 'blur(8px)', color: '#fff' }}
                >
                  <span>{currentUser?.fullName} (You)</span>
                  {isMuted && <MicOff className="w-3 h-3 text-rose-400" />}
                  {isHandRaised && <Hand className="w-3 h-3 text-amber-400" />}
                </div>
              </div>

              {/* Remote Participants */}
              {participants
                .filter((p) => p.userId !== currentUser?.id)
                .map((p) => (
                  <div
                    key={p.userId}
                    className="rounded-2xl overflow-hidden relative flex flex-col items-center justify-center min-h-[240px]"
                    style={{
                      background: 'var(--surface-1)',
                      border: p.isHandRaised ? '2px solid #D88A17' : '1px solid var(--border)',
                    }}
                  >
                    {remoteStreams[p.userId]?.getVideoTracks().length ? (
                      <video
                        autoPlay
                        playsInline
                        ref={(element) => {
                          const stream = remoteStreams[p.userId];
                          if (element && stream && element.srcObject !== stream) {
                            element.srcObject = stream;
                            void element.play().catch(() => undefined);
                          }
                        }}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    ) : (
                      <div className="avatar avatar-lg">{getInitials(p.fullName || p.userName || p.name)}</div>
                    )}
                    <div
                      className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg flex items-center gap-2 text-xs font-semibold"
                      style={{ background: 'rgba(11,15,23,0.78)', color: '#fff' }}
                    >
                      <span>{p.fullName || p.userName || p.name || 'Participant'}</span>
                      {p.isMuted && <MicOff className="w-3 h-3 text-rose-400" />}
                      {p.isHandRaised && <Hand className="w-3 h-3 text-amber-400" />}
                    </div>
                  </div>
                ))}
            </div>
          </div>

          {/* Right Utility Drawer */}
          {activeDrawer && (
            <aside
              className="w-80 sm:w-96 flex flex-col h-full shrink-0 animate-slide-left"
              style={{ background: 'var(--surface-1)', borderLeft: '1px solid var(--border)' }}
            >
              <div
                className="h-12 px-4 flex items-center justify-between shrink-0"
                style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--border)' }}
              >
                <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                  {activeDrawer === 'chat' && 'In-Call Chat'}
                  {activeDrawer === 'participants' && `Participants (${Math.max(1, participants.length)})`}
                  {activeDrawer === 'notes' && 'Shared Meeting Notes'}
                  {activeDrawer === 'whiteboard' && 'Collaborative Whiteboard'}
                </span>
                <button onClick={() => setActiveDrawer(null)} className="btn btn-ghost btn-icon-sm">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {activeDrawer === 'chat' && (
                <>
                  <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                    {inCallMessages.length === 0 && (
                      <p className="text-xs text-center py-8" style={{ color: 'var(--text-disabled)' }}>
                        No messages yet in this session.
                      </p>
                    )}
                    {inCallMessages.map((m) => (
                      <div
                        key={m.id}
                        className="p-2.5 rounded-xl space-y-1"
                        style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                      >
                        <div className="text-[11px] font-bold" style={{ color: '#7BA8FF' }}>
                          {m.senderName}
                        </div>
                        <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          {m.text}
                        </div>
                      </div>
                    ))}
                  </div>
                  <form
                    onSubmit={handleSendInCallChat}
                    className="p-3 flex items-center gap-2"
                    style={{ borderTop: '1px solid var(--border)' }}
                  >
                    <input
                      type="text"
                      value={inCallChatText}
                      onChange={(e) => setInCallChatText(e.target.value)}
                      placeholder="Message everyone…"
                      className="anix-input flex-1"
                      style={{ fontSize: 12, padding: '8px 10px' }}
                    />
                    <button type="submit" className="btn btn-primary btn-icon">
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </>
              )}

              {activeDrawer === 'participants' && (
                <div className="flex-1 overflow-y-auto p-3 space-y-2">
                  <div
                    className="flex items-center justify-between p-2.5 rounded-xl"
                    style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="avatar avatar-sm">{getInitials(currentUser?.fullName)}</div>
                      <div>
                        <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {currentUser?.fullName} (You)
                        </div>
                          <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{currentRole} · {transcriptConsent ? 'Transcript consented' : 'Transcript not consented'}</div>
                      </div>
                    </div>
                    {isMuted ? <MicOff className="w-3.5 h-3.5 text-rose-400" /> : <Mic className="w-3.5 h-3.5 text-emerald-400" />}
                  </div>
                  {participants
                    .filter((p) => p.userId !== currentUser?.id)
                    .map((p) => (
                      <div
                        key={p.userId}
                        className="flex items-center justify-between p-2.5 rounded-xl"
                        style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="avatar avatar-sm">{getInitials(p.fullName || p.name)}</div>
                          <div>
                            <span className="text-xs font-semibold block" style={{ color: 'var(--text-primary)' }}>{p.fullName || p.userName || p.name}</span>
                            <span style={{ fontSize: 10, color: p.transcriptionConsent ? '#17A879' : 'var(--text-muted)' }}>{p.transcriptionConsent ? 'Transcript consented' : 'Transcript not consented'}</span>
                          </div>
                        </div>
                        {p.isMuted ? <MicOff className="w-3.5 h-3.5 text-rose-400" /> : <Mic className="w-3.5 h-3.5 text-emerald-400" />}
                      </div>
                    ))}
                </div>
              )}

              {activeDrawer === 'notes' && (
                <div className="flex-1 flex flex-col p-3 gap-3">
                  <div className="grid grid-cols-3 gap-1 rounded-xl p-1" style={{ background: 'var(--surface-2)' }}>
                    {(['notes', 'transcript', 'recap'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setNotetakerTab(tab)}
                        className={`btn btn-sm ${notetakerTab === tab ? 'btn-primary' : 'btn-ghost'}`}
                      >
                        {tab === 'notes' ? 'Notes' : tab === 'transcript' ? 'Transcript' : 'Recap'}
                      </button>
                    ))}
                  </div>

                  {notetakerTab === 'notes' && (
                    <>
                      <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>Capture decisions, context, and owners while you meet. Notes are saved to this meeting.</p>
                      <textarea
                        value={meetingNotes}
                        onChange={(event) => setMeetingNotes(event.target.value)}
                        placeholder="Capture decisions, owners, and action items…"
                        className="anix-input flex-1 resize-none text-xs leading-relaxed"
                      />
                    </>
                  )}

                  {notetakerTab === 'transcript' && (
                    <div className="flex-1 flex flex-col gap-2.5 min-h-0">
                      <div className="p-2.5 rounded-xl text-[11px] leading-relaxed" style={{ background: 'rgba(79,124,255,0.08)', border: '1px solid rgba(79,124,255,0.2)', color: 'var(--text-secondary)' }}>
                        Live transcript runs in your browser and captures speech recognized from this device's microphone. It does not transcribe other attendees. Browser speech services may process audio; stop transcription at any time.
                      </div>
                      <label className="flex items-start gap-2 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        <input type="checkbox" checked={transcriptConsent} onChange={(event) => void handleTranscriptConsentChange(event.target.checked)} className="mt-0.5" />
                        <span>I consent to live transcription from my microphone. Every active attendee must also opt in.</span>
                      </label>
                      <p className="text-[10px]" style={{ color: allParticipantsConsented ? '#17A879' : 'var(--text-muted)' }}>
                        {participants.filter((participant) => participant.transcriptionConsent).length} of {participants.length} attendees opted in
                      </p>
                      <div className="flex items-center gap-2">
                        <select value={speechLanguage} onChange={(event) => setSpeechLanguage(event.target.value)} className="anix-input flex-1" disabled={isTranscribing} aria-label="Transcript language">
                          <option value="en-US">English (US)</option>
                          <option value="en-GB">English (UK)</option>
                          <option value="hi-IN">Hindi</option>
                          <option value="es-ES">Spanish</option>
                          <option value="fr-FR">French</option>
                          <option value="de-DE">German</option>
                          <option value="ja-JP">Japanese</option>
                        </select>
                        <button type="button" onClick={isTranscribing ? stopTranscription : startTranscription} disabled={!isTranscribing && !allParticipantsConsented} className={`btn btn-sm ${isTranscribing ? 'btn-danger' : 'btn-primary'}`}>
                          {isTranscribing ? 'Stop' : 'Start'}
                        </button>
                      </div>
                      <textarea value={transcript} onChange={(event) => setTranscript(event.target.value)} placeholder="Transcript from this device will appear here…" className="anix-input flex-1 resize-none text-xs leading-relaxed" />
                    </div>
                  )}

                  {notetakerTab === 'recap' && (
                    <div className="flex-1 flex flex-col gap-2.5 min-h-0">
                      <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>Create a structured draft from the notes and transcript. Review the result before sharing.</p>
                      <button type="button" onClick={generateDraftRecap} className="btn btn-secondary btn-sm self-start"><Sparkles className="w-3.5 h-3.5" /> Draft recap</button>
                      <textarea value={summaryDraft} onChange={(event) => setSummaryDraft(event.target.value)} placeholder="Draft summary…" className="anix-input flex-1 resize-none text-xs leading-relaxed" />
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>Action items ({actionItems.length})</span>
                        <button type="button" onClick={() => setActionItems((items) => [...items, ''])} className="btn btn-ghost btn-sm"><Plus className="w-3 h-3" /> Add</button>
                      </div>
                      <div className="max-h-32 overflow-y-auto space-y-1.5">
                        {actionItems.map((item, index) => (
                          <div key={`${index}-${item}`} className="flex gap-1.5">
                            <input value={item} onChange={(event) => setActionItems((items) => items.map((value, itemIndex) => itemIndex === index ? event.target.value : value))} className="anix-input flex-1" placeholder="Action and owner" />
                            <button type="button" onClick={() => setActionItems((items) => items.filter((_, itemIndex) => itemIndex !== index))} className="btn btn-ghost btn-icon-sm" aria-label="Remove action item"><X className="w-3.5 h-3.5" /></button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {transcriptError && <p role="status" className="text-[11px]" style={{ color: '#FF8A8E' }}>{transcriptError}</p>}
                  {notesSavedAt && <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Saved {new Date(notesSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>}
                  {notesSavedToast && (
                    <div className="flex items-center gap-2 text-xs" style={{ color: '#17A879' }}>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Published to Knowledge Base!</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <button onClick={() => void handleSaveMeetingDraft()} disabled={savingDraft} className="btn btn-secondary btn-sm" type="button">
                      <Save className="w-3.5 h-3.5" /> {savingDraft ? 'Saving…' : 'Save draft'}
                    </button>
                    <button
                      onClick={handleSaveNotesToKnowledge}
                      disabled={savingNotes}
                      className="btn btn-primary btn-sm flex-1"
                    >
                      {savingNotes ? 'Publishing…' : 'Publish to Knowledge'}
                    </button>
                    <button onClick={onOpenKnowledge} className="btn btn-secondary btn-sm">
                      Open Docs
                    </button>
                  </div>
                </div>
              )}

              {activeDrawer === 'whiteboard' && (
                <div className="flex-1 flex flex-col p-3 gap-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      {['#4F7CFF', '#17A879', '#D88A17', '#E5484D', '#F1F5F9'].map((c) => (
                        <button
                          key={c}
                          onClick={() => setBrushColor(c)}
                          className="w-5 h-5 rounded-full transition-transform"
                          style={{
                            background: c,
                            transform: brushColor === c ? 'scale(1.2)' : 'scale(1)',
                            border: brushColor === c ? '2px solid #fff' : 'none',
                          }}
                        />
                      ))}
                    </div>
                    <button onClick={clearWhiteboard} className="btn btn-secondary btn-sm">
                      <RotateCcw className="w-3 h-3" />
                      Clear
                    </button>
                  </div>
                  <canvas
                    ref={canvasRef}
                    width={340}
                    height={420}
                    onMouseDown={startDrawing}
                    onMouseMove={draw}
                    onMouseUp={stopDrawing}
                    onMouseLeave={stopDrawing}
                    className="rounded-xl cursor-crosshair w-full flex-1"
                    style={{ background: '#090D14', border: '1px solid var(--border-strong)' }}
                  />
                </div>
              )}
            </aside>
          )}
        </div>

        {/* Bottom Control Dock */}
        <div
          className="h-18 py-3 px-5 flex items-center justify-between shrink-0"
          style={{ background: 'var(--surface-1)', borderTop: '1px solid var(--border)' }}
        >
          <div className="hidden md:flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
            <Clock className="w-3.5 h-3.5" />
            <span>{currentTenant?.name}</span>
          </div>

          <div className="flex items-center gap-2 mx-auto md:mx-0">
            <button
              onClick={handleToggleMute}
              className={`btn btn-sm ${isMuted ? 'btn-danger' : 'btn-secondary'}`}
              title={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span className="hidden sm:inline">{isMuted ? 'Muted' : 'Mic'}</span>
            </button>

            <button
              onClick={handleToggleCamera}
              className={`btn btn-sm ${isCameraOff ? 'btn-danger' : 'btn-secondary'}`}
              title={isCameraOff ? 'Turn camera on' : 'Turn camera off'}
            >
              {isCameraOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
              <span className="hidden sm:inline">{isCameraOff ? 'Cam Off' : 'Camera'}</span>
            </button>

            <button
              onClick={handleToggleScreenShare}
              className={`btn btn-sm ${isScreenSharing ? 'btn-primary' : 'btn-secondary'}`}
            >
              <Share2 className="w-4 h-4" />
              <span className="hidden sm:inline">{isScreenSharing ? 'Stop Share' : 'Share'}</span>
            </button>

            <button
              onClick={handleToggleHandRaise}
              className={`btn btn-sm ${isHandRaised ? 'btn-primary' : 'btn-secondary'}`}
            >
              <Hand className="w-4 h-4" />
            </button>

            <button
              onClick={() => setActiveDrawer(activeDrawer === 'notes' ? null : 'notes')}
              className={`btn btn-sm ${activeDrawer === 'notes' ? 'btn-primary' : 'btn-secondary'}`}
              title="Open meeting notetaker"
            >
              <Sparkles className="w-4 h-4" />
              <span className="hidden sm:inline">Notetaker</span>
            </button>

            <div className="w-px h-6 mx-1" style={{ background: 'var(--border)' }} />

            <button
              onClick={() => setActiveDrawer(activeDrawer === 'chat' ? null : 'chat')}
              className={`btn btn-sm ${activeDrawer === 'chat' ? 'btn-primary' : 'btn-secondary'}`}
            >
              <MessageSquare className="w-4 h-4" />
            </button>
            <button
              onClick={() => setActiveDrawer(activeDrawer === 'participants' ? null : 'participants')}
              className={`btn btn-sm ${activeDrawer === 'participants' ? 'btn-primary' : 'btn-secondary'}`}
            >
              <Users className="w-4 h-4" />
            </button>
            <button
              onClick={() => setActiveDrawer(activeDrawer === 'whiteboard' ? null : 'whiteboard')}
              className={`btn btn-sm ${activeDrawer === 'whiteboard' ? 'btn-primary' : 'btn-secondary'}`}
            >
              <PenTool className="w-4 h-4" />
            </button>

            <div className="w-px h-6 mx-1" style={{ background: 'var(--border)' }} />

            <button onClick={handleLeaveCall} className="btn btn-danger btn-sm">
              <PhoneOff className="w-4 h-4" />
              <span>Leave</span>
            </button>
            {(currentRole === 'Owner' || currentRole === 'Admin') && (
              <button onClick={handleEndCallForAll} className="btn btn-ghost btn-sm text-rose-400">
                End All
              </button>
            )}
          </div>

          <div className="hidden md:block w-24" />
        </div>
      </div>
    );
  }

  /* ══════════════════════════════════════════
     MEETINGS LOBBY
  ══════════════════════════════════════════ */
  return (
    <div
      className="workspace-route workspace-route--meetings flex-1 overflow-y-auto p-6 space-y-6 select-none"
      style={{ background: 'var(--app-bg)' }}
    >
      {/* Hero Banner */}
      <div
      className="p-6 rounded-2xl flex flex-wrap items-center justify-between gap-4 animate-slide-up"
        style={{
          background: 'linear-gradient(135deg, rgba(79,124,255,0.12) 0%, rgba(23,168,121,0.08) 100%)',
          border: '1px solid rgba(79,124,255,0.25)',
        }}
      >
        <div className="space-y-1.5 max-w-xl">
          <div className="flex items-center gap-2">
            <span className="chip chip-blue" style={{ fontSize: 10 }}>
              <Radio className="w-3 h-3" />
              Tenant-Isolated Huddles
            </span>
            <span className="chip chip-green" style={{ fontSize: 10 }}>
              Notes → Knowledge Base
            </span>
          </div>
          <h1 className="text-xl font-bold" style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
            Meetings & Video Huddles
          </h1>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Launch instant team huddles, collaborate on a shared whiteboard, and publish meeting notes directly to Knowledge docs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Enter meeting code…"
              className="anix-input font-mono"
              style={{ width: 170, padding: '8px 12px', fontSize: 12 }}
            />
            <button
              onClick={() => handleJoinByCode(joinCode)}
              disabled={!joinCode.trim()}
              className="btn btn-secondary btn-sm"
            >
              Join
            </button>
          </div>
          {currentRole !== 'Guest' && (
            <button onClick={() => setCreateModalOpen(true)} className="btn btn-gradient btn-sm">
              <Plus className="w-4 h-4" />
              Start Instant Meeting
            </button>
          )}
        </div>
      </div>

      {/* Active & Recent Meetings Grid */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            Workspace Rooms ({meetings.length})
          </h2>
          <div className="flex items-center gap-2">
            {loading && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Syncing rooms…</span>}
            <label className="relative flex items-center">
              <Search className="absolute left-3 w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
              <input type="search" value={meetingSearch} onChange={(event) => setMeetingSearch(event.target.value)} placeholder="Search meetings, notes…" className="anix-input" style={{ width: 230, padding: '8px 10px 8px 32px', fontSize: 12 }} />
            </label>
          </div>
        </div>

        {meetings.length === 0 ? (
          <div
            className="p-10 rounded-2xl text-center space-y-3"
            style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}
          >
            <Sparkles className="w-8 h-8 mx-auto" style={{ color: '#4F7CFF' }} />
            <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              No active meetings right now
            </p>
            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Start an instant huddle above or launch one directly from any team channel.
            </p>
          </div>
        ) : filteredMeetings.length === 0 ? (
          <div className="p-8 rounded-2xl text-center text-sm" style={{ background: 'var(--surface-1)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}>
            No meetings or notes match “{meetingSearch}”.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredMeetings.map((mtg) => {
              const isLive = mtg.status === 'active';
              return (
                <div
                  key={mtg.id}
                  className="p-4 rounded-2xl flex flex-col justify-between gap-4 transition-all"
                  style={{
                    background: 'var(--surface-1)',
                    border: isLive ? '1px solid rgba(23,168,121,0.35)' : '1px solid var(--border)',
                  }}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className={`chip ${isLive ? 'chip-green' : 'chip-slate'}`} style={{ fontSize: 10 }}>
                        {isLive ? 'Live Room' : mtg.status || 'Scheduled'}
                      </span>
                      {mtg.meetingCode && (
                        <button
                          type="button"
                          onClick={() => void copyMeetingCode(mtg.meetingCode)}
                          className="btn btn-ghost btn-sm font-mono"
                          style={{ color: 'var(--text-muted)', fontSize: 10, padding: '4px 7px' }}
                          title="Copy meeting code"
                          aria-label={`Copy meeting code ${mtg.meetingCode}`}
                        >
                          {copiedCode === mtg.meetingCode ? <CheckCircle2 className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          {copiedCode === mtg.meetingCode ? 'Copied' : mtg.meetingCode}
                        </button>
                      )}
                    </div>
                    <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                      {mtg.title}
                    </h3>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      Host: {mtg.hostName || 'Workspace Member'}
                    </p>
                  </div>

                  <button
                    onClick={() => handleJoinByCode(mtg.meetingCode || mtg.id)}
                    disabled={mtg.status === 'ended'}
                    className={`btn btn-sm w-full ${isLive ? 'btn-success' : 'btn-secondary'}`}
                  >
                    {mtg.status === 'ended' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
                    {isLive ? 'Join Live Huddle' : mtg.status === 'ended' ? 'Meeting ended' : 'Enter Room'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {preflightOpen && (
        <div className="modal-overlay" role="presentation">
          <section className="modal animate-spring-in" role="dialog" aria-modal="true" aria-labelledby="meeting-preflight-title" style={{ width: 'min(720px, calc(100vw - 32px))' }}>
            <div className="modal-header">
              <div>
                <h3 id="meeting-preflight-title" className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>Check your meeting setup</h3>
                <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>{pendingTitle ? `Starting ${pendingTitle}` : `Joining ${pendingJoinCode}`}</p>
              </div>
              <button type="button" onClick={handleCancelPreflight} className="btn btn-ghost btn-icon-sm" aria-label="Cancel setup"><X className="w-4 h-4" /></button>
            </div>

            <div className="modal-body grid md:grid-cols-[1.15fr_0.85fr] gap-4">
              <div className="rounded-2xl overflow-hidden relative min-h-56 flex items-center justify-center" style={{ background: '#080D16', border: '1px solid var(--border)' }}>
                <video ref={preflightVideoRef} autoPlay muted playsInline className="absolute inset-0 w-full h-full object-cover" />
                {(!mediaChecked || !localStreamRef.current?.getVideoTracks().length || isCameraOff) && (
                  <div className="relative flex flex-col items-center gap-2 p-8 text-center">
                    <div className="avatar avatar-lg">{getInitials(currentUser?.fullName)}</div>
                    <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{mediaChecked ? (isCameraOff ? 'Camera is off' : 'No camera preview available') : 'Camera preview appears after device check'}</span>
                  </div>
                )}
                <div className="absolute left-3 bottom-3 chip chip-slate" style={{ fontSize: 10 }}>Only visible to you before joining</div>
              </div>

              <div className="flex flex-col gap-3">
                <div className="p-3 rounded-xl space-y-2" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2"><Mic className="w-3.5 h-3.5" /> Microphone</span>
                    <strong style={{ color: mediaChecked && localStreamRef.current?.getAudioTracks().length ? '#17A879' : 'var(--text-muted)' }}>{mediaChecked ? (localStreamRef.current?.getAudioTracks().length ? 'Ready' : 'Unavailable') : 'Not checked'}</strong>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2"><Video className="w-3.5 h-3.5" /> Camera</span>
                    <strong style={{ color: mediaChecked && localStreamRef.current?.getVideoTracks().length ? '#17A879' : 'var(--text-muted)' }}>{mediaChecked ? (localStreamRef.current?.getVideoTracks().length ? 'Ready' : 'Unavailable') : 'Not checked'}</strong>
                  </div>
                  {deviceNames.length > 0 && <p className="text-[10px] pt-1" style={{ color: 'var(--text-muted)' }}>{deviceNames.join(' · ')}</p>}
                  {mediaChecked && (
                    <div className="flex gap-2 pt-1">
                      <button type="button" onClick={handleTogglePreflightMicTest} disabled={!localStreamRef.current?.getAudioTracks().length} className={`btn btn-sm flex-1 ${preflightMicTest ? 'btn-primary' : 'btn-secondary'}`}>
                        {preflightMicTest ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}{preflightMicTest ? 'Test mic' : 'Mic test off'}
                      </button>
                      <button type="button" onClick={() => void handleToggleCamera()} disabled={!localStreamRef.current?.getVideoTracks().length} className={`btn btn-sm flex-1 ${isCameraOff ? 'btn-danger' : 'btn-secondary'}`}>
                        {isCameraOff ? <VideoOff className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}{isCameraOff ? 'Cam off' : 'Cam on'}
                      </button>
                    </div>
                  )}
                  {mediaChecked && localStreamRef.current?.getAudioTracks().length ? (
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--surface-3)' }} aria-label="Microphone input level">
                      <div className="h-full rounded-full transition-[width] duration-100" style={{ width: `${Math.min(100, Math.max(3, micLevel * 100))}%`, background: micLevel > 0.02 ? '#17A879' : '#56657A' }} />
                    </div>
                  ) : null}
                </div>

                <div className="p-3 rounded-xl space-y-2 text-[11px] leading-relaxed" style={{ background: 'rgba(79,124,255,0.06)', border: '1px solid rgba(79,124,255,0.18)', color: 'var(--text-secondary)' }}>
                  <strong className="block" style={{ color: 'var(--text-primary)' }}>Before you join</strong>
                  <p>Use headphones to reduce echo, mute when you are not speaking, and share only the window you intend to show.</p>
                  <p>Meeting notes and live transcription are off by default. Ask attendees before transcribing; browser transcription may process audio through your browser's speech service.</p>
                </div>
              </div>
            </div>

            {mediaError && <div className="mx-5 mb-2 p-2.5 rounded-xl text-xs" role="status" style={{ background: 'rgba(229,72,77,0.1)', border: '1px solid rgba(229,72,77,0.25)', color: '#FF9A9E' }}>{mediaError}</div>}
            <div className="modal-footer flex-wrap">
              <button type="button" onClick={handleCancelPreflight} className="btn btn-secondary btn-sm">Cancel</button>
              <button type="button" onClick={() => void handleCheckDevices()} disabled={checkingDevices || joining} className="btn btn-secondary btn-sm">
                {checkingDevices ? 'Checking…' : mediaChecked ? 'Check again' : 'Check devices'}
              </button>
              <button type="button" onClick={() => void handlePreflightConnect(false)} disabled={joining} className="btn btn-ghost btn-sm">Join without audio/video</button>
              <button type="button" onClick={() => void handlePreflightConnect(true)} disabled={joining || checkingDevices || !mediaChecked || !localStreamRef.current?.getTracks().length} className="btn btn-gradient btn-sm">
                <Video className="w-3.5 h-3.5" />
                {joining ? 'Connecting…' : pendingTitle ? 'Start meeting' : 'Join meeting'}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Create Meeting Modal */}
      {createModalOpen && (
        <div className="modal-overlay">
          <form onSubmit={handleCreateInstantMeeting} className="modal animate-spring-in">
            <div className="modal-header">
              <div className="flex items-center gap-2">
                <Video className="w-4 h-4" style={{ color: '#4F7CFF' }} />
                <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Start Instant Huddle
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="btn btn-ghost btn-icon-sm"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="modal-body space-y-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Meeting Title
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Sprint 14 Architecture Sync"
                  className="anix-input"
                  autoFocus
                  required
                />
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="btn btn-secondary btn-sm"
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-gradient btn-sm">
                <Video className="w-3.5 h-3.5" />
                Launch Room
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmationDialog
        open={confirmEndAllOpen}
        onClose={() => setConfirmEndAllOpen(false)}
        onConfirm={confirmEndCallForAll}
        title="End meeting for all participants?"
        targetName={activeMeeting?.title}
        description="All active attendees will be disconnected from this huddle room immediately."
        confirmLabel="End meeting"
      />
    </div>
  );
};
