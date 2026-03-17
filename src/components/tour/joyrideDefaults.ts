import type { Props as JoyrideProps } from 'react-joyride';

export const joyrideLocale: JoyrideProps['locale'] = {
  back: 'Atrás',
  close: 'Cerrar',
  last: 'Finalizar',
  next: 'Siguiente',
  nextLabelWithProgress: 'Siguiente (Paso {step} de {steps})',
  skip: 'Saltar',
};

export const joyrideStyles: JoyrideProps['styles'] = {
  options: {
    arrowColor: 'hsl(var(--popover))',
    backgroundColor: 'hsl(var(--popover))',
    overlayColor: 'rgba(0, 0, 0, 0.55)',
    primaryColor: 'hsl(var(--primary))',
    textColor: 'hsl(var(--popover-foreground))',
    zIndex: 10000,
  },
  tooltipContainer: {
    textAlign: 'left',
  },
};

