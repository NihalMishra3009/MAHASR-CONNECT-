import QRCode from 'qrcode';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { RADII, SPACING } from '../theme/tokens';

interface QrCodeMatrixProps {
  value: string;
  size?: number;
}

export const QrCodeMatrix: React.FC<QrCodeMatrixProps> = ({ value, size = 200 }) => {
  const { modules, count } = useMemo(() => {
    const qr = QRCode.create(value || 'MAHSR-EMPTY', {
      errorCorrectionLevel: 'M',
    });
    const moduleCount = qr.modules.size;
    const cells: Array<{ x: number; y: number }> = [];
    for (let r = 0; r < moduleCount; r++) {
      for (let c = 0; c < moduleCount; c++) {
        if (qr.modules.get(r, c)) {
          cells.push({ x: c, y: r });
        }
      }
    }
    return { modules: cells, count: moduleCount };
  }, [value]);

  const cellSize = size / count;

  return (
    <View style={[styles.container, { width: size + 24, height: size + 24 }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Rect x={0} y={0} width={size} height={size} fill="#FFFFFF" />
        {modules.map((cell, idx) => (
          <Rect
            key={idx}
            x={cell.x * cellSize}
            y={cell.y * cellSize}
            width={Math.ceil(cellSize * 100) / 100}
            height={Math.ceil(cellSize * 100) / 100}
            fill="#090E16"
          />
        ))}
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.lg,
    padding: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
