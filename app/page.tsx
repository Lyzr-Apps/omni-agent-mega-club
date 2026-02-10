'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { FiSend, FiMic, FiMicOff, FiPhone, FiPhoneOff, FiAlertCircle, FiInfo, FiCheck, FiCopy, FiHeadphones, FiMessageSquare, FiLoader } from 'react-icons/fi'
import { copyToClipboard } from '@/lib/clipboard'

const AGENT_ID = '698adeff6156025eba0d8424'
const RAG_ID = '698adeecbc05ca46d0931e20'

interface ChatMessage {
  id: string
  role: 'user' | 'agent'
  content: string
  timestamp: string
  source?: 'text' | 'voice'
}

const QUICK_QUESTIONS = [
  'Track my order',
  'Return policy',
  'Technical help',
  'Account issues',
  'Billing questions',
]

const SAMPLE_MESSAGES: ChatMessage[] = [
  {
    id: 'sample-1',
    role: 'user',
    content: 'Hi, I need help. What services do you offer and how can I get started?',
    timestamp: '10:30 AM',
    source: 'text',
  },
  {
    id: 'sample-2',
    role: 'agent',
    content:
      "Hello! I'm so glad you reached out. I'd love to help you get started with our services.\n\nTo make sure I give you the best information about what we offer and how to begin, could you tell me a little more about what you're looking for? For example, are you interested in product support, signing up for our services, or learning more about what we provide?\n\nOnce I know a bit more about your needs, I can guide you step-by-step to get started. Please let me know, and I'm here to help every step of the way! Is there anything specific you're interested in today?",
    timestamp: '10:30 AM',
    source: 'text',
  },
  {
    id: 'sample-3',
    role: 'user',
    content: 'I want to know about your return policy.',
    timestamp: '10:31 AM',
    source: 'text',
  },
  {
    id: 'sample-4',
    role: 'agent',
    content:
      "Our return policy allows you to return most items within 30 days of purchase for a full refund. Here are the key details:\n\n1. Items must be in their original condition and packaging\n2. A receipt or proof of purchase is required\n3. Refunds are processed within 5-7 business days\n4. Some items like personalized products may not be eligible\n\nWould you like to start a return or do you have any other questions about our policy?",
    timestamp: '10:31 AM',
    source: 'text',
  },
]

function cleanTranscriptText(text: string): string {
  if (typeof text !== 'string') return String(text)
  return text.replace(/^(score\s*\n\s*)+/gi, '').trim()
}

function extractAgentMessage(data: Record<string, unknown>): string {
  const response = data?.response as Record<string, unknown> | undefined
  const result = response?.result as Record<string, unknown> | undefined
  const raw =
    (result?.message as string) ||
    (result?.raw_text as string) ||
    (response?.message as string) ||
    (data?.raw_response as string) ||
    ''
  const cleaned = cleanTranscriptText(raw)
  return cleaned || 'I apologize, I could not process your request. Please try again.'
}

function formatTimestamp(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function TypingIndicator() {
  return (
    <div className="flex items-end gap-3 max-w-[80%]">
      <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
        <FiHeadphones className="w-4 h-4 text-primary-foreground" />
      </div>
      <div
        className="px-4 py-3 rounded-2xl rounded-bl-sm border"
        style={{
          background: 'rgba(255, 255, 255, 0.75)',
          backdropFilter: 'blur(16px)',
          border: '1px solid rgba(255,255,255,0.18)',
        }}
      >
        <div className="flex items-center gap-1.5">
          <div
            className="w-2 h-2 rounded-full bg-primary animate-bounce"
            style={{ animationDelay: '0ms' }}
          />
          <div
            className="w-2 h-2 rounded-full bg-primary animate-bounce"
            style={{ animationDelay: '150ms' }}
          />
          <div
            className="w-2 h-2 rounded-full bg-primary animate-bounce"
            style={{ animationDelay: '300ms' }}
          />
        </div>
      </div>
    </div>
  )
}

function VoiceVisualizer({ isActive }: { isActive: boolean }) {
  return (
    <div className="flex items-center justify-center gap-1.5 h-16">
      {Array.from({ length: 7 }).map((_, i) => (
        <div
          key={i}
          className="w-1.5 rounded-full transition-all duration-300"
          style={{
            height: isActive ? `${14 + Math.abs(3 - i) * 8}px` : '8px',
            background: isActive
              ? 'hsl(160 85% 35%)'
              : 'hsl(160 25% 40% / 0.3)',
            animation: isActive
              ? `voiceBar 0.8s ease-in-out infinite alternate`
              : 'none',
            animationDelay: `${i * 0.1}s`,
          }}
        />
      ))}
      <style>{`
        @keyframes voiceBar {
          0% { transform: scaleY(0.4); }
          100% { transform: scaleY(1.6); }
        }
      `}</style>
    </div>
  )
}

function AgentAvatar() {
  return (
    <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center flex-shrink-0 shadow-md shadow-primary/20">
      <FiHeadphones className="w-4 h-4 text-primary-foreground" />
    </div>
  )
}

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [activeChannel, setActiveChannel] = useState<'text' | 'voice'>('text')
  const [sampleDataOn, setSampleDataOn] = useState(false)
  const [sessionId, setSessionId] = useState('')
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // Voice state
  const [voiceState, setVoiceState] = useState<
    'idle' | 'connecting' | 'connected' | 'error'
  >('idle')
  const [isMicActive, setIsMicActive] = useState(false)
  const [voiceTranscript, setVoiceTranscript] = useState('')
  const [voiceThinking, setVoiceThinking] = useState(false)

  // Voice refs
  const wsRef = useRef<WebSocket | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null)
  const sampleRateRef = useRef<number>(24000)
  const playbackContextRef = useRef<AudioContext | null>(null)

  // Deduplication refs for voice transcripts
  const lastAgentMsgIdRef = useRef<string | null>(null)
  const lastUserMsgIdRef = useRef<string | null>(null)
  const agentTranscriptBufferRef = useRef<string>('')
  const userTranscriptBufferRef = useRef<string>('')
  const agentDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const userDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const scrollAreaRef = useRef<HTMLDivElement>(null)
  const userId = 'customer_web_user'

  useEffect(() => {
    setSessionId(`session_${Date.now().toString(36)}`)
  }, [])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading, voiceThinking])

  const displayedMessages =
    sampleDataOn && messages.length === 0 ? SAMPLE_MESSAGES : messages

  const handleCopy = useCallback(async (text: string, id: string) => {
    const success = await copyToClipboard(text)
    if (success) {
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 2000)
    }
  }, [])

  const sendTextMessage = useCallback(
    async (messageText: string) => {
      if (!messageText.trim() || isLoading) return
      const userMsg: ChatMessage = {
        id: `msg-${Date.now()}`,
        role: 'user',
        content: messageText.trim(),
        timestamp: formatTimestamp(new Date()),
        source: 'text',
      }
      setMessages((prev) => [...prev, userMsg])
      setInputValue('')
      setIsLoading(true)
      setActiveAgentId(AGENT_ID)

      try {
        const result = await callAIAgent(messageText.trim(), AGENT_ID, {
          user_id: userId,
          session_id: sessionId,
        })
        const agentText = result?.success
          ? extractAgentMessage(result as unknown as Record<string, unknown>)
          : result?.error || 'Sorry, something went wrong. Please try again.'
        const agentMsg: ChatMessage = {
          id: `msg-${Date.now()}-agent`,
          role: 'agent',
          content: agentText,
          timestamp: formatTimestamp(new Date()),
          source: 'text',
        }
        setMessages((prev) => [...prev, agentMsg])
      } catch {
        const errorMsg: ChatMessage = {
          id: `msg-${Date.now()}-error`,
          role: 'agent',
          content: 'I apologize, but I encountered an error. Please try again.',
          timestamp: formatTimestamp(new Date()),
          source: 'text',
        }
        setMessages((prev) => [...prev, errorMsg])
      } finally {
        setIsLoading(false)
        setActiveAgentId(null)
      }
    },
    [isLoading, sessionId]
  )

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        sendTextMessage(inputValue)
      }
    },
    [inputValue, sendTextMessage]
  )

  // Voice helpers
  const floatTo16BitPCM = useCallback(
    (float32Array: Float32Array): Int16Array => {
      const int16Array = new Int16Array(float32Array.length)
      for (let i = 0; i < float32Array.length; i++) {
        const s = Math.max(-1, Math.min(1, float32Array[i]))
        int16Array[i] = s < 0 ? s * 0x8000 : s * 0x7fff
      }
      return int16Array
    },
    []
  )

  const int16ToBase64 = useCallback((int16Array: Int16Array): string => {
    const bytes = new Uint8Array(int16Array.buffer)
    let binary = ''
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i])
    }
    return btoa(binary)
  }, [])

  const base64ToInt16 = useCallback((base64: string): Int16Array => {
    const binary = atob(base64)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i)
    }
    return new Int16Array(bytes.buffer)
  }, [])

  const playAudioResponse = useCallback(
    (base64Audio: string, sr: number) => {
      try {
        if (
          !playbackContextRef.current ||
          playbackContextRef.current.state === 'closed'
        ) {
          playbackContextRef.current = new AudioContext({ sampleRate: sr })
        }
        const ctx = playbackContextRef.current
        const int16Data = base64ToInt16(base64Audio)
        const float32Data = new Float32Array(int16Data.length)
        for (let i = 0; i < int16Data.length; i++) {
          float32Data[i] = int16Data[i] / 32768
        }
        const audioBuffer = ctx.createBuffer(1, float32Data.length, sr)
        audioBuffer.getChannelData(0).set(float32Data)
        const bufferSource = ctx.createBufferSource()
        bufferSource.buffer = audioBuffer
        bufferSource.connect(ctx.destination)
        bufferSource.start()
      } catch (err) {
        console.error('Audio playback error:', err)
      }
    },
    [base64ToInt16]
  )

  const stopVoice = useCallback(() => {
    if (processorRef.current) {
      processorRef.current.disconnect()
      processorRef.current = null
    }
    if (sourceRef.current) {
      sourceRef.current.disconnect()
      sourceRef.current = null
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop())
      mediaStreamRef.current = null
    }
    if (
      audioContextRef.current &&
      audioContextRef.current.state !== 'closed'
    ) {
      audioContextRef.current.close()
      audioContextRef.current = null
    }
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }
    if (
      playbackContextRef.current &&
      playbackContextRef.current.state !== 'closed'
    ) {
      playbackContextRef.current.close()
      playbackContextRef.current = null
    }
    // Clear debounce timers and transcript buffers
    if (agentDebounceRef.current) {
      clearTimeout(agentDebounceRef.current)
      agentDebounceRef.current = null
    }
    if (userDebounceRef.current) {
      clearTimeout(userDebounceRef.current)
      userDebounceRef.current = null
    }
    lastAgentMsgIdRef.current = null
    lastUserMsgIdRef.current = null
    agentTranscriptBufferRef.current = ''
    userTranscriptBufferRef.current = ''
    setIsMicActive(false)
    setVoiceState('idle')
    setVoiceThinking(false)
    setVoiceTranscript('')
  }, [])

  const startVoice = useCallback(async () => {
    if (voiceState === 'connecting' || voiceState === 'connected') return
    setVoiceState('connecting')
    setVoiceTranscript('')
    setVoiceThinking(false)

    try {
      const res = await fetch(
        'https://voice-sip.studio.lyzr.ai/session/start',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ agentId: AGENT_ID }),
        }
      )
      if (!res.ok) {
        throw new Error(`Session start failed: ${res.status}`)
      }
      const data = await res.json()
      const wsUrl = data?.wsUrl
      const sr = data?.audioConfig?.sampleRate ?? 24000
      sampleRateRef.current = sr

      if (!wsUrl) throw new Error('No WebSocket URL received')

      const ws = new WebSocket(wsUrl)
      wsRef.current = ws

      ws.onopen = async () => {
        setVoiceState('connected')
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              sampleRate: sr,
              channelCount: 1,
              echoCancellation: true,
              noiseSuppression: true,
            },
          })
          mediaStreamRef.current = stream
          const actx = new AudioContext({ sampleRate: sr })
          audioContextRef.current = actx
          const audioSource = actx.createMediaStreamSource(stream)
          sourceRef.current = audioSource
          const processor = actx.createScriptProcessor(4096, 1, 1)
          processorRef.current = processor

          processor.onaudioprocess = (e) => {
            if (ws.readyState === WebSocket.OPEN) {
              const inputData = e.inputBuffer.getChannelData(0)
              const pcm16 = floatTo16BitPCM(inputData)
              const b64 = int16ToBase64(pcm16)
              ws.send(
                JSON.stringify({ type: 'audio', audio: b64, sampleRate: sr })
              )
            }
          }
          audioSource.connect(processor)
          processor.connect(actx.destination)
          setIsMicActive(true)
        } catch (micErr) {
          console.error('Microphone access denied:', micErr)
          setVoiceState('error')
          ws.close()
        }
      }

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)
          if (msg.type === 'audio' && msg.audio) {
            playAudioResponse(msg.audio, sampleRateRef.current)
          } else if (msg.type === 'transcript') {
            const rawText = msg.text || msg.transcript || ''
            const role = msg.role || 'agent'
            const isFinal = msg.is_final === true || msg.isFinal === true
            const text = cleanTranscriptText(rawText)
            if (!text) return

            if (role === 'user') {
              // For user transcripts: update-in-place or create new
              if (isFinal || !lastUserMsgIdRef.current) {
                // Final transcript or first chunk: commit as a message
                if (userDebounceRef.current) {
                  clearTimeout(userDebounceRef.current)
                  userDebounceRef.current = null
                }
                const msgId = lastUserMsgIdRef.current || `voice-user-${Date.now()}`
                const finalText = isFinal ? text : (userTranscriptBufferRef.current ? userTranscriptBufferRef.current + ' ' + text : text)
                const userMsg: ChatMessage = {
                  id: msgId,
                  role: 'user',
                  content: finalText,
                  timestamp: formatTimestamp(new Date()),
                  source: 'voice',
                }
                setMessages((prev) => {
                  const existing = prev.findIndex((m) => m.id === msgId)
                  if (existing >= 0) {
                    const updated = [...prev]
                    updated[existing] = userMsg
                    return updated
                  }
                  return [...prev, userMsg]
                })
                if (isFinal) {
                  lastUserMsgIdRef.current = null
                  userTranscriptBufferRef.current = ''
                } else {
                  lastUserMsgIdRef.current = msgId
                  userTranscriptBufferRef.current = finalText
                }
                setVoiceTranscript('')
              } else {
                // Partial: accumulate and update-in-place with debounce
                userTranscriptBufferRef.current = userTranscriptBufferRef.current ? userTranscriptBufferRef.current + ' ' + text : text
                const msgId = lastUserMsgIdRef.current
                const buffered = userTranscriptBufferRef.current
                setMessages((prev) => {
                  const existing = prev.findIndex((m) => m.id === msgId)
                  if (existing >= 0) {
                    const updated = [...prev]
                    updated[existing] = { ...updated[existing], content: buffered }
                    return updated
                  }
                  return [...prev, {
                    id: msgId!,
                    role: 'user' as const,
                    content: buffered,
                    timestamp: formatTimestamp(new Date()),
                    source: 'voice' as const,
                  }]
                })
                // Auto-finalize after 1.5s of silence
                if (userDebounceRef.current) clearTimeout(userDebounceRef.current)
                userDebounceRef.current = setTimeout(() => {
                  lastUserMsgIdRef.current = null
                  userTranscriptBufferRef.current = ''
                  userDebounceRef.current = null
                }, 1500)
              }
            } else {
              // Agent transcript: update-in-place to avoid duplicates
              setVoiceThinking(false)
              if (isFinal || !lastAgentMsgIdRef.current) {
                // Final or first chunk: commit
                if (agentDebounceRef.current) {
                  clearTimeout(agentDebounceRef.current)
                  agentDebounceRef.current = null
                }
                const msgId = lastAgentMsgIdRef.current || `voice-agent-${Date.now()}`
                const finalText = isFinal ? text : (agentTranscriptBufferRef.current ? agentTranscriptBufferRef.current + ' ' + text : text)
                const agentMsg: ChatMessage = {
                  id: msgId,
                  role: 'agent',
                  content: finalText,
                  timestamp: formatTimestamp(new Date()),
                  source: 'voice',
                }
                setMessages((prev) => {
                  const existing = prev.findIndex((m) => m.id === msgId)
                  if (existing >= 0) {
                    const updated = [...prev]
                    updated[existing] = agentMsg
                    return updated
                  }
                  return [...prev, agentMsg]
                })
                if (isFinal) {
                  lastAgentMsgIdRef.current = null
                  agentTranscriptBufferRef.current = ''
                } else {
                  lastAgentMsgIdRef.current = msgId
                  agentTranscriptBufferRef.current = finalText
                }
              } else {
                // Partial: accumulate and update-in-place
                agentTranscriptBufferRef.current = agentTranscriptBufferRef.current ? agentTranscriptBufferRef.current + ' ' + text : text
                const msgId = lastAgentMsgIdRef.current
                const buffered = agentTranscriptBufferRef.current
                setMessages((prev) => {
                  const existing = prev.findIndex((m) => m.id === msgId)
                  if (existing >= 0) {
                    const updated = [...prev]
                    updated[existing] = { ...updated[existing], content: buffered }
                    return updated
                  }
                  return [...prev, {
                    id: msgId!,
                    role: 'agent' as const,
                    content: buffered,
                    timestamp: formatTimestamp(new Date()),
                    source: 'voice' as const,
                  }]
                })
                // Auto-finalize after 2s of silence
                if (agentDebounceRef.current) clearTimeout(agentDebounceRef.current)
                agentDebounceRef.current = setTimeout(() => {
                  lastAgentMsgIdRef.current = null
                  agentTranscriptBufferRef.current = ''
                  agentDebounceRef.current = null
                }, 2000)
              }
            }
          } else if (msg.type === 'thinking') {
            setVoiceThinking(true)
            // Reset agent tracking for new turn
            lastAgentMsgIdRef.current = null
            agentTranscriptBufferRef.current = ''
          } else if (msg.type === 'clear') {
            setVoiceThinking(false)
            setVoiceTranscript('')
            // Reset agent tracking
            lastAgentMsgIdRef.current = null
            agentTranscriptBufferRef.current = ''
          } else if (msg.type === 'error') {
            const errText =
              msg.message || msg.error || 'Voice error occurred'
            const errMsg: ChatMessage = {
              id: `voice-error-${Date.now()}`,
              role: 'agent',
              content: errText,
              timestamp: formatTimestamp(new Date()),
              source: 'voice',
            }
            setMessages((prev) => [...prev, errMsg])
          }
        } catch {
          // Non-JSON message, ignore
        }
      }

      ws.onerror = () => {
        setVoiceState('error')
      }

      ws.onclose = () => {
        setVoiceState('idle')
        setIsMicActive(false)
      }
    } catch (err) {
      console.error('Voice connection error:', err)
      setVoiceState('error')
    }
  }, [voiceState, floatTo16BitPCM, int16ToBase64, playAudioResponse])

  const toggleVoice = useCallback(() => {
    if (voiceState === 'connected' || voiceState === 'connecting') {
      stopVoice()
    } else {
      startVoice()
    }
  }, [voiceState, stopVoice, startVoice])

  // Clean up voice on channel switch or unmount
  useEffect(() => {
    if (activeChannel === 'text') {
      stopVoice()
    }
  }, [activeChannel, stopVoice])

  useEffect(() => {
    return () => {
      stopVoice()
    }
  }, [stopVoice])

  return (
    <div className="min-h-screen bg-background text-foreground font-sans">
      {/* Gradient background layer */}
      <div
        className="fixed inset-0 -z-10"
        style={{
          background:
            'linear-gradient(135deg, hsl(160 40% 94%) 0%, hsl(180 35% 93%) 30%, hsl(160 35% 95%) 60%, hsl(140 40% 94%) 100%)',
        }}
      />

      <div className="flex flex-col h-screen max-w-3xl mx-auto">
        {/* ========== HEADER ========== */}
        <header
          className="flex-shrink-0 sticky top-0 z-30 px-4 sm:px-6 py-3"
          style={{
            background: 'rgba(255,255,255,0.72)',
            backdropFilter: 'blur(16px)',
            borderBottom: '1px solid rgba(255,255,255,0.18)',
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center shadow-lg shadow-primary/20">
                <FiHeadphones className="w-5 h-5 text-primary-foreground" />
              </div>
              <div>
                <h1
                  className="text-lg font-semibold text-foreground leading-none"
                  style={{ letterSpacing: '-0.01em' }}
                >
                  Customer Support
                </h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Always here to help
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 sm:gap-4">
              {/* Sample Data Toggle */}
              <div className="hidden sm:flex items-center gap-2">
                <Label
                  htmlFor="sample-toggle"
                  className="text-xs text-muted-foreground cursor-pointer select-none"
                >
                  Sample
                </Label>
                <Switch
                  id="sample-toggle"
                  checked={sampleDataOn}
                  onCheckedChange={setSampleDataOn}
                />
              </div>
              {/* Channel Toggle */}
              <div
                className="flex items-center rounded-full p-0.5"
                style={{
                  background: 'hsl(160 30% 93%)',
                  border: '1px solid hsl(160 28% 88% / 0.5)',
                }}
              >
                <button
                  onClick={() => setActiveChannel('text')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-200 ${
                    activeChannel === 'text'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <FiMessageSquare className="w-3.5 h-3.5" />
                  Text
                </button>
                <button
                  onClick={() => setActiveChannel('voice')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-200 ${
                    activeChannel === 'voice'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <FiPhone className="w-3.5 h-3.5" />
                  Voice
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* ========== MAIN CHAT AREA ========== */}
        <div
          className="flex-1 overflow-y-auto px-4 sm:px-6 py-4"
          ref={scrollAreaRef}
        >
          {/* Welcome / Empty State - Text */}
          {displayedMessages.length === 0 &&
            !isLoading &&
            activeChannel === 'text' && (
              <div className="flex flex-col items-center justify-center h-full gap-6 py-12">
                <div
                  className="w-20 h-20 rounded-2xl flex items-center justify-center"
                  style={{
                    background: 'hsl(160 85% 35% / 0.1)',
                    border: '1px solid hsl(160 85% 35% / 0.2)',
                  }}
                >
                  <FiHeadphones className="w-10 h-10 text-primary" />
                </div>
                <div className="text-center max-w-md">
                  <h2
                    className="text-2xl font-semibold text-foreground mb-2"
                    style={{ letterSpacing: '-0.01em', lineHeight: '1.3' }}
                  >
                    Welcome! How can we help you today?
                  </h2>
                  <p
                    className="text-sm text-muted-foreground"
                    style={{ lineHeight: '1.55' }}
                  >
                    Ask a question about our products, services, or policies.
                    Our AI assistant is ready to help you 24/7.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 mt-2">
                  {QUICK_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      onClick={() => sendTextMessage(q)}
                      className="px-4 py-2.5 rounded-full text-sm font-medium text-foreground hover:bg-primary hover:text-primary-foreground transition-all duration-200 shadow-sm hover:shadow-md cursor-pointer"
                      style={{
                        background: 'rgba(255, 255, 255, 0.8)',
                        backdropFilter: 'blur(8px)',
                        border: '1px solid hsl(160 28% 88% / 0.6)',
                      }}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

          {/* Welcome / Empty State - Voice */}
          {displayedMessages.length === 0 &&
            activeChannel === 'voice' &&
            voiceState === 'idle' && (
              <div className="flex flex-col items-center justify-center h-full gap-6 py-12">
                <div
                  className="w-20 h-20 rounded-2xl flex items-center justify-center"
                  style={{
                    background: 'hsl(160 85% 35% / 0.1)',
                    border: '1px solid hsl(160 85% 35% / 0.2)',
                  }}
                >
                  <FiMic className="w-10 h-10 text-primary" />
                </div>
                <div className="text-center max-w-md">
                  <h2
                    className="text-2xl font-semibold text-foreground mb-2"
                    style={{ letterSpacing: '-0.01em', lineHeight: '1.3' }}
                  >
                    Voice Support
                  </h2>
                  <p
                    className="text-sm text-muted-foreground"
                    style={{ lineHeight: '1.55' }}
                  >
                    Tap the microphone button below to start a voice
                    conversation with our AI assistant.
                  </p>
                </div>
              </div>
            )}

          {/* Messages */}
          <div className="space-y-4">
            {Array.isArray(displayedMessages) &&
              displayedMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex items-end gap-3 ${
                    msg.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                  style={{
                    animation: 'fadeInUp 0.3s ease-out',
                  }}
                >
                  {msg.role === 'agent' && <AgentAvatar />}
                  <div
                    className={`relative group max-w-[78%] ${
                      msg.role === 'user' ? 'order-1' : ''
                    }`}
                  >
                    <div
                      className={`px-4 py-3 text-sm whitespace-pre-wrap ${
                        msg.role === 'user'
                          ? 'bg-primary text-primary-foreground shadow-md'
                          : 'text-card-foreground shadow-sm'
                      }`}
                      style={{
                        lineHeight: '1.55',
                        borderRadius:
                          msg.role === 'user'
                            ? '0.875rem 0.875rem 0.25rem 0.875rem'
                            : '0.875rem 0.875rem 0.875rem 0.25rem',
                        ...(msg.role === 'user'
                          ? {
                              boxShadow:
                                '0 4px 6px -1px hsl(160 85% 35% / 0.15)',
                            }
                          : {
                              background: 'rgba(255, 255, 255, 0.75)',
                              backdropFilter: 'blur(16px)',
                              border: '1px solid rgba(255,255,255,0.18)',
                            }),
                      }}
                    >
                      {msg.content}
                    </div>
                    <div
                      className={`flex items-center gap-2 mt-1 ${
                        msg.role === 'user' ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      <span className="text-[10px] text-muted-foreground">
                        {msg.timestamp}
                      </span>
                      {msg.source === 'voice' && (
                        <Badge
                          variant="outline"
                          className="text-[9px] px-1.5 py-0 h-4 text-primary"
                          style={{
                            borderColor: 'hsl(160 85% 35% / 0.3)',
                          }}
                        >
                          voice
                        </Badge>
                      )}
                    </div>
                    {/* Copy button on agent messages */}
                    {msg.role === 'agent' && (
                      <button
                        onClick={() => handleCopy(msg.content, msg.id)}
                        className="absolute -right-8 top-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 p-1 rounded-md hover:bg-muted"
                      >
                        {copiedId === msg.id ? (
                          <FiCheck className="w-3.5 h-3.5 text-primary" />
                        ) : (
                          <FiCopy className="w-3.5 h-3.5 text-muted-foreground" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              ))}

            {/* Typing indicator */}
            {isLoading && <TypingIndicator />}
            {voiceThinking && <TypingIndicator />}

            {/* Voice transcript preview */}
            {voiceTranscript && (
              <div className="flex items-end gap-3">
                <AgentAvatar />
                <div
                  className="px-4 py-3 text-sm text-muted-foreground italic"
                  style={{
                    borderRadius: '0.875rem 0.875rem 0.875rem 0.25rem',
                    background: 'rgba(255, 255, 255, 0.5)',
                    backdropFilter: 'blur(8px)',
                    border: '1px solid hsl(160 28% 88% / 0.3)',
                  }}
                >
                  {voiceTranscript}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* ========== QUICK ACTIONS (shown when few messages) ========== */}
        {activeChannel === 'text' &&
          displayedMessages.length > 0 &&
          displayedMessages.length <= 2 &&
          !isLoading && (
            <div className="flex-shrink-0 px-4 sm:px-6 pb-2">
              <div className="flex flex-wrap gap-1.5">
                {QUICK_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => sendTextMessage(q)}
                    className="px-3 py-1.5 rounded-full text-xs font-medium text-secondary-foreground hover:bg-primary hover:text-primary-foreground transition-all duration-200 cursor-pointer"
                    style={{
                      background: 'hsl(160 30% 93% / 0.8)',
                      border: '1px solid hsl(160 28% 88% / 0.4)',
                    }}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

        {/* ========== VOICE MODE CONTROLS ========== */}
        {activeChannel === 'voice' && (
          <div
            className="flex-shrink-0 px-4 sm:px-6 py-6"
            style={{ borderTop: '1px solid hsl(160 28% 88% / 0.3)' }}
          >
            <div className="flex flex-col items-center gap-4">
              {/* Connection Status */}
              <div className="flex items-center gap-2">
                <div
                  className={`w-2 h-2 rounded-full ${
                    voiceState === 'connected'
                      ? 'bg-emerald-500 animate-pulse'
                      : voiceState === 'connecting'
                      ? 'bg-amber-500 animate-pulse'
                      : voiceState === 'error'
                      ? 'bg-red-500'
                      : 'bg-gray-300'
                  }`}
                />
                <span className="text-xs text-muted-foreground font-medium">
                  {voiceState === 'idle' && 'Ready to connect'}
                  {voiceState === 'connecting' && 'Connecting...'}
                  {voiceState === 'connected' && 'Connected - Listening'}
                  {voiceState === 'error' && 'Connection failed'}
                </span>
              </div>

              {/* Visualizer */}
              <VoiceVisualizer isActive={isMicActive} />

              {/* Mic Button */}
              <button
                onClick={toggleVoice}
                className="w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 shadow-lg cursor-pointer"
                style={{
                  background:
                    voiceState === 'connected'
                      ? 'hsl(0 84% 60%)'
                      : voiceState === 'connecting'
                      ? 'hsl(45 95% 50%)'
                      : 'hsl(160 85% 35%)',
                  color: 'white',
                  boxShadow:
                    voiceState === 'connected'
                      ? '0 10px 25px hsl(0 84% 60% / 0.3)'
                      : '0 10px 25px hsl(160 85% 35% / 0.3)',
                  animation:
                    voiceState === 'connecting'
                      ? 'pulse 1.5s ease-in-out infinite'
                      : 'none',
                }}
              >
                {voiceState === 'connecting' ? (
                  <FiLoader className="w-8 h-8 animate-spin" />
                ) : voiceState === 'connected' ? (
                  <FiPhoneOff className="w-8 h-8" />
                ) : (
                  <FiMic className="w-8 h-8" />
                )}
              </button>

              <p className="text-xs text-muted-foreground">
                {voiceState === 'connected'
                  ? 'Tap to disconnect'
                  : voiceState === 'connecting'
                  ? 'Please wait...'
                  : 'Tap to speak'}
              </p>

              {voiceState === 'error' && (
                <div
                  className="flex items-center gap-2 text-xs px-3 py-1.5 rounded-full"
                  style={{
                    color: 'hsl(0 84% 60%)',
                    background: 'hsl(0 84% 60% / 0.1)',
                  }}
                >
                  <FiAlertCircle className="w-3.5 h-3.5" />
                  <span>Could not connect. Please try again.</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========== TEXT INPUT AREA ========== */}
        {activeChannel === 'text' && (
          <div
            className="flex-shrink-0 px-4 sm:px-6 py-3"
            style={{
              background: 'rgba(255,255,255,0.65)',
              backdropFilter: 'blur(16px)',
              borderTop: '1px solid rgba(255,255,255,0.18)',
            }}
          >
            <div className="flex items-center gap-2">
              <Input
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type your question..."
                disabled={isLoading}
                className="flex-1 rounded-full px-4 py-2.5 text-sm border-border/50 focus-visible:ring-primary/30 placeholder:text-muted-foreground/60"
                style={{
                  background: 'rgba(255, 255, 255, 0.6)',
                }}
              />
              <Button
                onClick={() => sendTextMessage(inputValue)}
                disabled={!inputValue.trim() || isLoading}
                size="icon"
                className="rounded-full w-10 h-10 bg-primary hover:bg-primary/90 text-primary-foreground shadow-md disabled:opacity-40 disabled:shadow-none transition-all duration-200 flex-shrink-0"
                style={{
                  boxShadow: '0 4px 12px hsl(160 85% 35% / 0.2)',
                }}
              >
                {isLoading ? (
                  <FiLoader className="w-4 h-4 animate-spin" />
                ) : (
                  <FiSend className="w-4 h-4" />
                )}
              </Button>
            </div>
          </div>
        )}

        {/* ========== AGENT INFO FOOTER ========== */}
        <div
          className="flex-shrink-0 px-4 sm:px-6 py-2.5"
          style={{
            background: 'rgba(255,255,255,0.5)',
            backdropFilter: 'blur(12px)',
            borderTop: '1px solid rgba(255,255,255,0.18)',
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <div
                  className={`w-2 h-2 rounded-full transition-colors duration-300 ${
                    activeAgentId
                      ? 'bg-amber-500 animate-pulse'
                      : 'bg-emerald-500'
                  }`}
                />
                <span
                  className="text-xs font-medium text-foreground"
                  style={{ letterSpacing: '-0.01em' }}
                >
                  Customer Service Agent
                </span>
              </div>
              <Separator orientation="vertical" className="h-3" />
              <div className="flex items-center gap-1">
                <FiMessageSquare className="w-3 h-3 text-muted-foreground" />
                <FiPhone className="w-3 h-3 text-muted-foreground" />
              </div>
              <Separator orientation="vertical" className="h-3 hidden sm:block" />
              <div className="hidden sm:flex items-center gap-1">
                <FiInfo className="w-3 h-3 text-muted-foreground" />
                <span className="text-[10px] text-muted-foreground">
                  Knowledge Base Active
                </span>
              </div>
            </div>
            <Badge
              variant="outline"
              className="text-[10px] h-5 px-2 text-primary"
              style={{
                borderColor: 'hsl(160 85% 35% / 0.3)',
                background: 'hsl(160 85% 35% / 0.05)',
              }}
            >
              {activeAgentId ? 'Processing...' : 'Online'}
            </Badge>
          </div>
        </div>
      </div>

      {/* Global animation styles */}
      <style>{`
        @keyframes fadeInUp {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  )
}
