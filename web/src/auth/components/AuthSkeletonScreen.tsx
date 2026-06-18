import React from "react";
import { useTranslation } from "react-i18next";

const AuthSkeletonScreen: React.FC = () => {
  const { t } = useTranslation("status");

  return (
    <div className="auth-skeleton" aria-label={t("loading?.application")} aria-busy="true">
      {/* Header */}
      <div className="auth-skeleton__header">
        <div className="auth-skeleton__brand auth-skeleton__shimmer" />
        <div className="auth-skeleton__header-actions">
          <div className="auth-skeleton__action-dot auth-skeleton__shimmer" />
          <div className="auth-skeleton__action-dot auth-skeleton__shimmer" />
        </div>
      </div>

      <div className="auth-skeleton__workarea">
        {/* Left Sidebar */}
        <aside className="auth-skeleton__rail">
          <div className="auth-skeleton__rail-top-dot auth-skeleton__shimmer" />
          <div className="auth-skeleton__rail-stack">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="auth-skeleton__rail-icon auth-skeleton__shimmer" />
            ))}
          </div>
          <div className="auth-skeleton__rail-avatar auth-skeleton__shimmer" />
        </aside>

        {/* Main Content Shell */}
        <div className="auth-skeleton__main-shell">
          {/* Tabs Row */}
          <div className="auth-skeleton__tabs-row">
            <div className="auth-skeleton__tab auth-skeleton__tab--active auth-skeleton__shimmer" />
            <div className="auth-skeleton__tab auth-skeleton__shimmer" />
            <div className="auth-skeleton__tab-plus auth-skeleton__shimmer" />
          </div>

          {/* Split Layout: Canvas + Chat Panel */}
          <div className="auth-skeleton__split">
            {/* Canvas Area */}
            <div className="auth-skeleton__canvas-area">
              <div className="auth-skeleton__canvas-glow" />
              
              {/* Hero Title + Cards */}
              <div className="auth-skeleton__hero" style={{ padding: '32px 24px' }}>
                <div className="auth-skeleton__title auth-skeleton__shimmer" />
                <div className="auth-skeleton__cards">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div key={idx} className="auth-skeleton__card auth-skeleton__shimmer" />
                  ))}
                </div>
              </div>
            </div>

            {/* Chat Panel */}
            <div className="auth-skeleton__chat-panel">
              {/* Chat Header */}
              <div className="auth-skeleton__chat-head">
                <div className="auth-skeleton__chat-title auth-skeleton__shimmer" />
                <div className="auth-skeleton__chat-tools">
                  <div className="auth-skeleton__chat-tool auth-skeleton__shimmer" />
                  <div className="auth-skeleton__chat-tool auth-skeleton__shimmer" />
                  <div className="auth-skeleton__chat-tool auth-skeleton__shimmer" />
                </div>
              </div>

              {/* Chat Messages Area */}
              <div style={{ flex: 1, padding: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {Array.from({ length: 2 }).map((_, idx) => (
                  <div key={idx} style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                    <div 
                      className="auth-skeleton__shimmer" 
                      style={{ width: '28px', height: '28px', borderRadius: '50%' }} 
                    />
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div 
                        className="auth-skeleton__shimmer" 
                        style={{ height: '12px', width: '60%', borderRadius: '6px' }} 
                      />
                      <div 
                        className="auth-skeleton__shimmer" 
                        style={{ height: '12px', width: '85%', borderRadius: '6px' }} 
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Chat Composer */}
              <div className="auth-skeleton__chat-composer">
                <div className="auth-skeleton__chat-textarea auth-skeleton__shimmer">
                  <div className="auth-skeleton__textarea-line" />
                  <div className="auth-skeleton__textarea-line" style={{ width: '70%' }} />
                </div>
                <div className="auth-skeleton__chat-composer-footer">
                  <div className="auth-skeleton__chat-pill auth-skeleton__shimmer" />
                  <div className="auth-skeleton__chat-pill auth-skeleton__shimmer" />
                  <div className="auth-skeleton__chat-send auth-skeleton__shimmer" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuthSkeletonScreen;
