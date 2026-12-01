const React = require('react');
const { View } = require('react-native');
module.exports = function DateTimePicker(props) {
  return React.createElement(View, { ...props, testID: 'native-date-time-picker' });
};
