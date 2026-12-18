import React from 'react';
import {
  Container,
  CornerRadius,
  IconImage,
  MaterialLibrary,
  RoundedRectangleShapeProvider,
  TextColor,
  TextStyle,
  TextView,
} from '@wearables-ui-toolkit/mrbd';
import { chevronLeftOutline, chevronRightOutline } from '@wearables-ui-toolkit/icons';

const pillShape = new RoundedRectangleShapeProvider(CornerRadius.FULL);

interface DateNavBarProps {
  label: string;
  onPrev: () => void;
  onCenter: () => void;
  onNext: () => void;
  prevAriaLabel: string;
  centerAriaLabel: string;
  nextAriaLabel: string;
}

/**
 * Compact 48px-tall Meta Ray-Ban Display date navigation bar built with
 * official MaterialLibrary.button() pills so all 600x600 calendar views
 * preserve generous vertical breathing room.
 */
export const DateNavBar: React.FC<DateNavBarProps> = ({
  label,
  onPrev,
  onCenter,
  onNext,
  prevAriaLabel,
  centerAriaLabel,
  nextAriaLabel,
}) => {
  return (
    <div className="mrbd-date-bar">
      <Container
        focusable
        clickable
        material={MaterialLibrary.button()}
        shapeProvider={pillShape}
        width={52}
        height={48}
        onClick={onPrev}
        aria-label={prevAriaLabel}
        contentStyle={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <IconImage source={chevronLeftOutline} className="mrbd-nav-icon" />
      </Container>

      <Container
        focusable
        clickable
        material={MaterialLibrary.button()}
        shapeProvider={pillShape}
        width="100%"
        height={48}
        style={{ flex: 1, minWidth: 0 }}
        onClick={onCenter}
        aria-label={centerAriaLabel}
        contentStyle={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '0 14px',
        }}
      >
        <TextView
          textStyle={TextStyle.BODY2_EMPHASIZED}
          textColor={TextColor.PRIMARY}
          className="mrbd-clamp-1"
        >
          {label}
        </TextView>
      </Container>

      <Container
        focusable
        clickable
        material={MaterialLibrary.button()}
        shapeProvider={pillShape}
        width={52}
        height={48}
        onClick={onNext}
        aria-label={nextAriaLabel}
        contentStyle={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <IconImage source={chevronRightOutline} className="mrbd-nav-icon" />
      </Container>
    </div>
  );
};
