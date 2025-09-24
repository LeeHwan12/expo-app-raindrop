import { Button, FlatList, Image, Text, TextInput, View } from "react-native";

export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>React Native 기본 예제</Text>
      <TextInput placeholder="여기에 입력하세요" style={styles.input} />
      <Button title="확인" onPress={() => alert("눌렀습니다!")} />
      <Image source={{ uri: "https://placekitten.com/200/200" }} style={styles.image} />
      <FlatList
        data={[{ id: "1", text: "항목 1" }, { id: "2", text: "항목 2" }]}
        keyExtractor={item => item.id}
        renderItem={({ item }) => <Text>{item.text}</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", alignItems: "center", padding: 16 },
  title: { fontSize: 20, fontWeight: "bold", marginBottom: 10 },
  input: { borderWidth: 1, borderColor: "#ccc", width: "100%", padding: 8, marginBottom: 10 },
  image: { width: 100, height: 100, margin: 10 },
});