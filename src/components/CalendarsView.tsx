import React, { useState } from 'react';
import {
  Button,
  ButtonGroup,
  ButtonGroupAlignment,
  Chip,
  ChipStyle,
  CornerRadius,
  IconTintColor,
  InputTextView,
  ListItem,
  MaterialLibrary,
  RoundedRectangleShapeProvider,
  StaticContainer,
  SubtitleTextColor,
  TextColor,
  TextStyle,
  TextView,
  VerticalList,
} from '@wearables-ui-toolkit/mrbd';
import {
  arrowLoginOutline,
  arrowLogoutOutline,
  arrowsRefreshOutline,
  arrowsSyncCloudOutline,
  calendarBadgeCheckFilled,
  circleCheckFilled,
  circleInfoOutline,
  keyOutline,
  phoneBadgeArrowRightFilled,
} from '@wearables-ui-toolkit/icons';
import { useCalendar } from '../context/CalendarContext';
import { formatTime } from '../utils/dateUtils';
import { CalendarColorBadge } from './CalendarColorBadge';

const cardShape = new RoundedRectangleShapeProvider(CornerRadius.SMALL);

export const CalendarsView: React.FC = () => {
  const {
    mode,
    isGoogleConnected,
    hasRefreshToken,
    userProfile,
    clientId,
    setClientId,
    calendars,
    selectedCalendarIds,
    allUnfilteredEventsCountByCalendar,
    isLoading,
    error,
    lastSyncedAt,
    setIsPairingModalOpen,
    toggleCalendar,
    selectOnlyCalendar,
    selectAllCalendars,
    connectGoogle,
    disconnectGoogle,
    syncNow,
  } = useCalendar();

  const [showClientIdEditor, setShowClientIdEditor] = useState(false);
  const [draftClientId, setDraftClientId] = useState(clientId);

  const primaryCalendar = calendars.find((c) => c.primary) ?? calendars[0];

  const handleSaveClientId = (val: string) => {
    setClientId(val);
    setDraftClientId(val);
    setShowClientIdEditor(false);
  };

  return (
    <div className="mrbd-tab-page">
      <VerticalList className="mrbd-agenda-list" contentStyle={{ gap: 10 }}>
        {/* Google Account Sync Status Card */}
        <StaticContainer
          material={MaterialLibrary.defaultStatic()}
          shapeProvider={cardShape}
          width="100%"
          contentStyle={{
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div className="mrbd-sync-header">
            <div className="mrbd-sync-title-block">
              <TextView textStyle={TextStyle.BODY1_EMPHASIZED} textColor={TextColor.PRIMARY}>
                {isGoogleConnected ? 'Google Calendar' : 'Modalità Demo'}
              </TextView>
              <TextView
                textStyle={TextStyle.META2}
                textColor={TextColor.SECONDARY}
                className="mrbd-clamp-1"
              >
                {isGoogleConnected
                  ? userProfile?.email || 'Account connesso'
                  : 'Connetti il tuo account Google per i tuoi calendari'}
              </TextView>
            </div>
            <Chip
              text={isGoogleConnected ? 'Live' : 'Demo'}
              icon={isGoogleConnected ? circleCheckFilled : arrowsSyncCloudOutline}
              chipStyle={isGoogleConnected ? ChipStyle.EMPHASIZED : ChipStyle.DEEMPHASIZED}
              isLoading={isLoading}
            />
          </div>

          {lastSyncedAt && (
            <TextView textStyle={TextStyle.META3} textColor={TextColor.PLACEHOLDER}>
              Aggiornato {formatTime(lastSyncedAt)} • {selectedCalendarIds.length}/
              {calendars.length} calendari
              {isGoogleConnected && hasRefreshToken ? ' • Auto-rinnovo' : ''}
            </TextView>
          )}

          {error && (
            <div className="mrbd-error-banner">
              <TextView textStyle={TextStyle.META2} textColor={TextColor.PRIMARY}>
                {error}
              </TextView>
            </div>
          )}
        </StaticContainer>

        {/* Primary Account Action Buttons */}
        <ButtonGroup alignment={ButtonGroupAlignment.CENTER}>
          {isGoogleConnected ? (
            <>
              <Button
                title="Sincronizza"
                alwaysShowText
                icon={arrowsRefreshOutline}
                showLoader={isLoading}
                onClick={() => void syncNow()}
              />
              <Button
                title="Disconnetti"
                alwaysShowText
                icon={arrowLogoutOutline}
                iconTintColor={IconTintColor.SECONDARY}
                onClick={disconnectGoogle}
              />
            </>
          ) : (
            <>
              <Button
                title="Da Smartphone"
                alwaysShowText
                icon={phoneBadgeArrowRightFilled}
                iconTintColor={IconTintColor.ACCENT}
                onClick={() => setIsPairingModalOpen(true)}
              />
              <Button
                title={clientId.trim() ? 'Login diretto' : 'Client ID'}
                alwaysShowText
                icon={clientId.trim() ? arrowLoginOutline : keyOutline}
                showLoader={isLoading}
                onClick={() => {
                  if (!clientId.trim()) {
                    setDraftClientId(clientId);
                    setShowClientIdEditor((prev) => !prev);
                  } else {
                    void connectGoogle(false);
                  }
                }}
              />
            </>
          )}
        </ButtonGroup>

        {/* Optional In-App Google OAuth Client ID Setup */}
        {showClientIdEditor && !isGoogleConnected && (
          <StaticContainer
            material={MaterialLibrary.defaultStatic()}
            shapeProvider={cardShape}
            width="100%"
            contentStyle={{
              padding: '12px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <TextView textStyle={TextStyle.LABEL_EMPHASIZED} textColor={TextColor.PRIMARY}>
              Google OAuth Client ID
            </TextView>
            <TextView textStyle={TextStyle.META3} textColor={TextColor.SECONDARY}>
              Incolla il Client ID Web di Google Cloud (o imposta VITE_GOOGLE_CLIENT_ID in .env).
            </TextView>
            <InputTextView
              text={draftClientId}
              hint="xxxxx.apps.googleusercontent.com"
              onTextChange={setDraftClientId}
              onSend={handleSaveClientId}
              showActionButton
              actionLabel="Salva Client ID"
            />
            <ButtonGroup alignment={ButtonGroupAlignment.START}>
              <Button
                title="Salva"
                alwaysShowText
                icon={circleCheckFilled}
                onClick={() => handleSaveClientId(draftClientId)}
              />
              <Button
                title="Login Redirect"
                alwaysShowText
                icon={arrowsSyncCloudOutline}
                onClick={() => {
                  handleSaveClientId(draftClientId);
                  if (draftClientId.trim()) {
                    void connectGoogle(true);
                  }
                }}
              />
            </ButtonGroup>
          </StaticContainer>
        )}

        {/* Section Header + Quick Select All / Primary */}
        <div className="mrbd-section-header">
          <TextView textStyle={TextStyle.LABEL_EMPHASIZED} textColor={TextColor.SECONDARY}>
            {mode === 'google' ? 'Calendari Google' : 'I tuoi calendari'}
          </TextView>
          <TextView textStyle={TextStyle.META3} textColor={TextColor.PLACEHOLDER}>
            {selectedCalendarIds.length}/{calendars.length} attivi
          </TextView>
        </div>

        {/* Interactive Multi-Calendar Picker */}
        {calendars.map((cal) => {
          const isChecked = selectedCalendarIds.includes(cal.id);
          const count = allUnfilteredEventsCountByCalendar[cal.id] ?? 0;
          const roleLabel = cal.primary
            ? 'Principale'
            : cal.accessRole === 'reader'
              ? 'Sola lettura'
              : cal.accessRole === 'writer'
                ? 'Condiviso'
                : 'Personale';

          return (
            <ListItem
              key={cal.id}
              title={cal.summary}
              subtitle={`${roleLabel}${count > 0 ? ` • ${count} impegni` : ''}`}
              subtitleTextColor={
                isChecked ? SubtitleTextColor.PRIMARY : SubtitleTextColor.SECONDARY
              }
              avatarPrimaryContent={
                <CalendarColorBadge
                  color={cal.backgroundColor}
                  label={cal.summary}
                  dimmed={!isChecked}
                />
              }
              showSwitch
              checked={isChecked}
              onCheckedChange={() => toggleCalendar(cal.id)}
              onClick={() => toggleCalendar(cal.id)}
            />
          );
        })}

        {/* Quick Multi-Calendar Bulk Controls */}
        <ButtonGroup alignment={ButtonGroupAlignment.CENTER} style={{ marginTop: 4 }}>
          <Button
            title="Tutti"
            alwaysShowText
            icon={calendarBadgeCheckFilled}
            onClick={selectAllCalendars}
          />
          {primaryCalendar && (
            <Button
              title="Solo principale"
              alwaysShowText
              icon={circleInfoOutline}
              onClick={() => selectOnlyCalendar(primaryCalendar.id)}
            />
          )}
        </ButtonGroup>
      </VerticalList>
    </div>
  );
};
