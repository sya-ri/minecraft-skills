import java.io.DataOutputStream;
import java.io.IOException;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;

// Read one bounded PNG from stdin and write 256 big-endian ARGB pixels in row order.
class IconPixels {
    public static void main(String[] args) {
        var reader = ImageIO.getImageReadersByFormatName("png").next();
        try (var input = new MemoryCacheImageInputStream(System.in)) {
            reader.setInput(input, true, true);
            if (reader.getWidth(0) != 16 || reader.getHeight(0) != 16) {
                System.exit(2);
            }
            var image = reader.read(0);
            var output = new DataOutputStream(System.out);
            for (int pixel : image.getRGB(0, 0, 16, 16, null, 0, 16)) {
                output.writeInt(pixel);
            }
            output.flush();
        } catch (IOException invalidImage) {
            System.exit(2);
        } finally {
            reader.dispose();
        }
    }
}
